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
	"path"
	"strings"
	"time"
)

// appVersion 是应用版本号。每次发布只需改这一处：health 接口与页面页脚都会同步显示。
const appVersion = "v2026.12.31.1"

//go:embed schema.sql
var schemaSQL string

// 前端资源整个 web 目录都打进二进制：
//   - web/dist 是 React（Vite）构建产物，优先使用；
//   - web/index.html 等是迁移前的原生页面，作为尚未执行前端构建时的兜底。
//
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

// spaHandler 提供前端页面：命中静态文件则直接返回，否则回落到 index.html。
// 前端用的是 hash 路由（#lessons），正常不会触发回落；这里兜底是为了直接访问
// /lessons 这类路径时也能拿到应用。
func spaHandler(root fs.FS) http.Handler {
	files := http.FileServer(http.FS(root))
	index, err := fs.ReadFile(root, "index.html")
	if err != nil {
		log.Fatal(err)
	}
	writeIndex := func(w http.ResponseWriter) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write(index)
	}

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if name == "" || name == "." {
			name = "index.html"
		}
		// 直接输出入口页，绕开 FileServer 对 /index.html 的规范化重定向
		if name == "index.html" {
			writeIndex(w)
			return
		}
		if f, err := root.Open(name); err == nil {
			st, statErr := f.Stat()
			f.Close()
			if statErr == nil && !st.IsDir() {
				files.ServeHTTP(w, r)
				return
			}
		}
		// 未命中静态文件：回落到入口页（SPA 路由）
		writeIndex(w)
	})
}

// withStaticHeaders 给前端资源加缓存策略：带哈希的静态资源长缓存，
// index.html 不缓存，保证发版后立刻拿到新版本。
func withStaticHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/assets/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
		}
		next.ServeHTTP(w, r)
	})
}

// webRoot 决定对外提供哪一套前端：优先 React 构建产物 web/dist，
// 没有构建过则回落到旧版原生页面，保证 go run . 永远不会白屏。
func webRoot() fs.FS {
	if _, err := fs.Stat(webFS, "web/dist/index.html"); err == nil {
		if dist, err := fs.Sub(webFS, "web/dist"); err == nil {
			return dist
		}
	}
	legacy, err := fs.Sub(webFS, "web")
	if err != nil {
		log.Fatal(err)
	}
	return legacy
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
	fmt.Printf("  现有记录 : 家庭 %d · 用户 %d · 课程 %d · 场地 %d · 装备 %d · 大类 %d\n",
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
	mux.HandleFunc("/api/users/reset-password", requireAuth(db, resetUserPasswordHandler(db)))
	mux.HandleFunc("/api/family-users", requireAuth(db, familyUsersHandler(db)))
	mux.HandleFunc("/api/hours", requireAuth(db, hoursHandler(db)))
	mux.HandleFunc("/api/sessions", requireAuth(db, sessionHandler(db)))
	mux.HandleFunc("/api/state", requireAuth(db, stateHandler(db)))
	mux.HandleFunc("/api/pages/", requireAuth(db, pageHandler(db)))
	for _, res := range []string{"lessons", "bookings", "rackets", "skills"} {
		r := res
		mux.HandleFunc("/api/"+r, requireAuth(db, collectionHandler(db, r)))
		mux.HandleFunc("/api/"+r+"/", requireAuth(db, itemHandler(db, r)))
	}
	webRootFS := webRoot()
	mux.Handle("/", withStaticHeaders(spaHandler(webRootFS)))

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
