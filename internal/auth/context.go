package auth

import (
	"context"
	"net/http"
	"strings"

	"tennis-journal/internal/access"
	"tennis-journal/internal/model"
)

type ctxKey int

const userCtxKey ctxKey = 1

func CurrentUser(r *http.Request) *model.User {
	if u, ok := r.Context().Value(userCtxKey).(*model.User); ok {
		return u
	}
	return nil
}

// ScopeOf 从请求里解析可见范围：普通用户忽略 family 参数。
func ScopeOf(r *http.Request) access.Scope {
	u := CurrentUser(r)
	return access.NewScope(u, strings.TrimSpace(r.URL.Query().Get("family")))
}

func WithUser(r *http.Request, u *model.User) *http.Request {
	return r.WithContext(context.WithValue(r.Context(), userCtxKey, u))
}
