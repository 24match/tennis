package middleware

import (
	"context"
	"database/sql"
	"net/http"
	"time"

	"tennis-journal/internal/auth"
	"tennis-journal/internal/httpx"
)

// RequireAuth 拦截未登录请求，并把当前用户放进 context。
func RequireAuth(db *sql.DB, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()
		c, err := r.Cookie(auth.SessionCookie)
		token := ""
		if err == nil {
			token = c.Value
		}
		u, err := auth.LookupSession(ctx, db, token)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		if u == nil {
			httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "请先登录", "code": "unauthorized"})
			return
		}
		next(w, auth.WithUser(r, u))
	}
}
