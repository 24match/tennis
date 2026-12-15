package main

import (
	"context"
	"database/sql"
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"net/url"
	"os"
	"time"
)

// appVersion 是应用版本号。每次发布只需改这一处：health 接口与页面页脚都会同步显示。
const appVersion = "v2026.12.15.1"

//go:embed schema.sql
var schemaSQL string

//go:embed web
var webFS embed.FS

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// 登录态靠 cookie，所以不能再用通配符 *；回显来源并允许携带凭据
		if origin := r.Header.Get("Origin"); origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Vary", "Origin")
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		w.Header().Set("Access-Control-Max-Age", "86400")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func dsnSummary() string {
	u, err := url.Parse(dsn())
	if err != nil {
		return "(连接串格式有误)"
	}
	user := ""
	if u.User != nil {
		user = u.User.Username() + "@"
	}
	return fmt.Sprintf("postgres://%s%s%s", user, u.Host, u.Path)
}

// runPing 只读自检：不建表、不写入，仅确认连接串是否正确。
func runPing(db *sql.DB) {
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	var version, dbname, dbuser string
	if err := db.QueryRowContext(ctx, `SELECT version(), current_database(), current_user`).
		Scan(&version, &dbname, &dbuser); err != nil {
		log.Fatalf("查询失败：%v", err)
	}
	fmt.Println("网球课记 · 只读连接测试")
	fmt.Println("  连接地址 :", dsnSummary())
	fmt.Println("  数据库   :", shortVersion(version))
	fmt.Printf("  当前库   : %s    当前用户 : %s\n", dbname, dbuser)
	fmt.Println("  结果     : OK（未建表、未写入任何数据）")
}

func runCheck(db *sql.DB) {
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	var version string
	if err := db.QueryRowContext(ctx, `SELECT version()`).Scan(&version); err != nil {
		log.Fatalf("数据库查询失败：%v", err)
	}
	counts, err := tableCounts(ctx, db)
	if err != nil {
		log.Fatalf("读取表行数失败：%v", err)
	}
	fmt.Println("网球课记 · 数据库自检")
	fmt.Println("  版本号   :", appVersion)
	fmt.Println("  连接地址 :", dsnSummary())
	fmt.Println("  数据库   :", shortVersion(version))
	fmt.Println("  表结构   : families / users / sessions / skills / lessons / lesson_skills / bookings / rackets 已就绪")
	fmt.Printf("  现有记录 : 家庭 %d · 用户 %d · 课程 %d · 订场 %d · 球拍 %d · 大类 %d\n",
		counts["families"], counts["users"], counts["lessons"], counts["bookings"], counts["rackets"], counts["skills"])
	fmt.Println("  结果     : OK，可以执行 go run . 启动服务")
}

func main() {
	checkOnly := flag.Bool("check", false, "数据库连通性 + 自动建表自检，不启动服务")
	pingOnly := flag.Bool("ping", false, "只读连接测试，不建表、不写入")
	port := flag.String("port", "", "服务端口，默认 8080（也可用环境变量 PORT）")
	flag.Parse()

	loadDotEnv(".env")

	// 配置还没填账号时，直接给出明确提示，而不是抛一个驱动层的报错。
	if os.Getenv("DATABASE_URL") == "" && os.Getenv("PGUSER") == "" {
		fmt.Fprintln(os.Stderr, "尚未填写数据库账号，服务无法连接。")
		fmt.Fprintln(os.Stderr, "请编辑项目根目录的 .env，填写这两行后重新启动：")
		fmt.Fprintln(os.Stderr, "  PGUSER=你的数据库用户名")
		fmt.Fprintln(os.Stderr, "  PGPASSWORD=你的数据库密码")
		fmt.Fprintf(os.Stderr, "当前目标：%s:%s / %s\n",
			envOr("PGHOST", "localhost"), envOr("PGPORT", "5432"), envOr("PGDATABASE", "tennis_journal"))
		os.Exit(1)
	}

	db, err := openDB()
	if err != nil {
		fmt.Fprintln(os.Stderr, "无法连接 PostgreSQL：", err)
		fmt.Fprintln(os.Stderr, "目标：", dsnSummary())
		fmt.Fprintln(os.Stderr, "请复制 .env.example 为 .env 并填写 DATABASE_URL，或设置 PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE。")
		os.Exit(1)
	}
	defer db.Close()

	if *pingOnly {
		runPing(db)
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := migrate(ctx, db); err != nil {
		log.Fatalf("初始化表结构失败：%v", err)
	}
	if err := seedSkills(ctx, db); err != nil {
		log.Fatalf("初始化动作库失败：%v", err)
	}

	if *checkOnly {
		runCheck(db)
		return
	}

	mux := http.NewServeMux()

	// 公开接口：健康检查与登录相关
	mux.HandleFunc("/api/health", healthHandler(db))
	mux.HandleFunc("/api/auth/status", authStatusHandler(db))
	mux.HandleFunc("/api/auth/setup", setupHandler(db))
	mux.HandleFunc("/api/auth/login", loginHandler(db))
	mux.HandleFunc("/api/auth/logout", logoutHandler(db))
	mux.HandleFunc("/api/auth/password", requireAuth(db, passwordHandler(db)))

	// 以下接口都需要登录
	mux.HandleFunc("/api/families", requireAuth(db, familiesHandler(db)))
	mux.HandleFunc("/api/users", requireAuth(db, usersHandler(db)))
	mux.HandleFunc("/api/hours", requireAuth(db, hoursHandler(db)))
	mux.HandleFunc("/api/state", requireAuth(db, stateHandler(db)))
	for _, res := range []string{"lessons", "bookings", "rackets", "skills"} {
		r := res
		mux.HandleFunc("/api/"+r, requireAuth(db, collectionHandler(db, r)))
		mux.HandleFunc("/api/"+r+"/", requireAuth(db, itemHandler(db, r)))
	}
	webRoot, err := fs.Sub(webFS, "web")
	if err != nil {
		log.Fatal(err)
	}
	mux.Handle("/", http.FileServer(http.FS(webRoot)))

	p := *port
	if p == "" {
		p = envOr("PORT", "8080")
	}
	addr := ":" + p
	log.SetFlags(log.LstdFlags)
	fmt.Println("────────────────────────────────────────────")
	fmt.Println("  网球课记 · The Grass Court Notebook")
	fmt.Println("  页面   : http://localhost" + addr)
	fmt.Println("  数据库 :", dsnSummary())
	fmt.Println("  自检   : go run . -check")
	fmt.Println("────────────────────────────────────────────")
	server := &http.Server{
		Addr:              addr,
		Handler:           withCORS(mux),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
	}
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("服务启动失败：%v", err)
	}
}
