package static

import (
	"io/fs"
	"log"
	"net/http"
	"path"
	"strings"
)

// Handler 优先返回静态资源，未命中时回退到 SPA 入口。
func Handler(root fs.FS) http.Handler {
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

// WithHeaders 给前端资源加缓存策略：带哈希的静态资源长缓存，
// index.html 不缓存，保证发版后立刻拿到新版本。
func WithHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/assets/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
		}
		next.ServeHTTP(w, r)
	})
}
