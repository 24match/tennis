package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"tennis-journal/internal/static"
)

// 前端是 hash 路由，正常不会命中未知路径；这里验证 SPA 回退不会 404。
func TestSPAHandlerFallsBackToIndex(t *testing.T) {
	root := webRoot()
	h := static.WithHeaders(static.Handler(root))

	cases := []struct {
		path       string
		wantStatus int
		wantBody   string
	}{
		{"/", http.StatusOK, "<div id=\"root\">"},
		{"/index.html", http.StatusOK, "<div id=\"root\">"},
		{"/lessons", http.StatusOK, "<div id=\"root\">"}, // SPA 回落
	}

	for _, c := range cases {
		req := httptest.NewRequest(http.MethodGet, c.path, nil)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)

		if rec.Code != c.wantStatus {
			t.Errorf("%s: 状态码 = %d, 期望 %d", c.path, rec.Code, c.wantStatus)
		}
		if !strings.Contains(rec.Body.String(), c.wantBody) {
			t.Errorf("%s: 响应体不含 %q，实际前 120 字节 = %q",
				c.path, c.wantBody, rec.Body.String()[:minInt(120, rec.Body.Len())])
		}
	}
}

// 哈希资源长缓存、入口页不缓存，保证发版后立刻拿到新版本。
func TestStaticCacheHeaders(t *testing.T) {
	h := static.WithHeaders(static.Handler(webRoot()))

	req := httptest.NewRequest(http.MethodGet, "/assets/index-abc123.js", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if cc := rec.Header().Get("Cache-Control"); !strings.Contains(cc, "immutable") {
		t.Errorf("哈希资源 Cache-Control = %q，期望包含 immutable", cc)
	}

	req = httptest.NewRequest(http.MethodGet, "/", nil)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if cc := rec.Header().Get("Cache-Control"); cc != "no-cache" {
		t.Errorf("入口页 Cache-Control = %q，期望 no-cache", cc)
	}
}

// 页面路由用 hash，链接里不出现路径，静态资源走 /assets。
func TestIndexHTMLReferencesAssets(t *testing.T) {
	root := webRoot()
	f, err := root.Open("index.html")
	if err != nil {
		t.Skipf("没有 index.html：%v", err)
	}
	defer f.Close()

	buf := make([]byte, 4096)
	n, _ := f.Read(buf)
	body := string(buf[:n])
	if !strings.Contains(body, "/assets/") {
		t.Errorf("index.html 没有引用 /assets/ 下的静态资源：%q", body)
	}
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}
