package main

import (
	"context"
	"embed"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"time"

	"tennis-journal/internal/app"
	"tennis-journal/internal/config"
	"tennis-journal/internal/database"
	"tennis-journal/internal/skill"
)

// appVersion 是应用版本号。每次发布只需改这一处：health 接口与页面页脚都会同步显示。
const appVersion = "v2026.12.31.2"

//go:embed schema.sql
var schemaSQL string

// 前端资源整个 web 目录都打进二进制：
//   - web/dist 是 React（Vite）构建产物，优先使用；
//   - web/index.html 等是迁移前的原生页面，作为尚未执行前端构建时的兜底。
//
//go:embed web
var webFS embed.FS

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

func main() {
	checkOnly := flag.Bool("check", false, "数据库连通性 + 自动建表自检，不启动服务")
	pingOnly := flag.Bool("ping", false, "只读连接测试，不建表、不写入")
	port := flag.String("port", "", "服务端口，默认 8080（也可用环境变量 PORT）")
	flag.Parse()

	config.LoadDotEnv(".env")

	// 配置还没填账号时，直接给出明确提示，而不是抛一个驱动层的报错。
	if os.Getenv("DATABASE_URL") == "" && os.Getenv("PGUSER") == "" {
		fmt.Fprintln(os.Stderr, "尚未填写数据库账号，服务无法连接。")
		fmt.Fprintln(os.Stderr, "请编辑项目根目录的 .env，填写这两行后重新启动：")
		fmt.Fprintln(os.Stderr, "  PGUSER=你的数据库用户名")
		fmt.Fprintln(os.Stderr, "  PGPASSWORD=你的数据库密码")
		fmt.Fprintf(os.Stderr, "当前目标：%s:%s / %s\n",
			config.EnvOr("PGHOST", "localhost"), config.EnvOr("PGPORT", "5432"), config.EnvOr("PGDATABASE", "tennis_journal"))
		os.Exit(1)
	}

	db, err := database.Open()
	if err != nil {
		fmt.Fprintln(os.Stderr, "无法连接 PostgreSQL：", err)
		fmt.Fprintln(os.Stderr, "目标：", config.DSNSummary())
		fmt.Fprintln(os.Stderr, "请复制 .env.example 为 .env 并填写 DATABASE_URL，或设置 PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE。")
		os.Exit(1)
	}
	defer db.Close()

	if *pingOnly {
		app.RunPing(db)
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := database.Migrate(ctx, db, schemaSQL); err != nil {
		log.Fatalf("初始化表结构失败：%v", err)
	}
	if err := skill.Seed(ctx, db); err != nil {
		log.Fatalf("初始化动作库失败：%v", err)
	}

	if *checkOnly {
		app.RunCheck(db, appVersion)
		return
	}

	p := *port
	if p == "" {
		p = config.EnvOr("PORT", "8080")
	}
	addr := ":" + p
	log.SetFlags(log.LstdFlags)
	fmt.Println("────────────────────────────────────────────")
	fmt.Println("  网球课记 · The Grass Court Notebook")
	fmt.Println("  页面   : http://localhost" + addr)
	fmt.Println("  数据库 :", config.DSNSummary())
	fmt.Println("  自检   : go run . -check")
	fmt.Println("────────────────────────────────────────────")
	server := &http.Server{
		Addr:              addr,
		Handler:           app.Router(db, webRoot(), appVersion),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
	}
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("服务启动失败：%v", err)
	}
}
