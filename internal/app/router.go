package app

import (
	"database/sql"
	"io/fs"
	"net/http"

	"tennis-journal/internal/auth"
	"tennis-journal/internal/family"
	"tennis-journal/internal/hours"
	"tennis-journal/internal/middleware"
	"tennis-journal/internal/query"
	"tennis-journal/internal/records"
	"tennis-journal/internal/session"
	"tennis-journal/internal/state"
	"tennis-journal/internal/static"
	"tennis-journal/internal/user"
)

func Router(db *sql.DB, webRootFS fs.FS, appVersion string) http.Handler {
	mux := http.NewServeMux()

	// 公开接口：健康检查与登录相关
	mux.HandleFunc("/api/health", healthHandler(db, appVersion))
	mux.HandleFunc("/api/auth/status", auth.StatusHandler(db))
	mux.HandleFunc("/api/auth/setup", auth.SetupHandler(db))
	mux.HandleFunc("/api/auth/login", auth.LoginHandler(db))
	mux.HandleFunc("/api/auth/logout", auth.LogoutHandler(db))
	// 以下接口都需要登录
	protected := func(path string, handler http.HandlerFunc) {
		mux.HandleFunc(path, middleware.RequireAuth(db, handler))
	}
	protected("/api/auth/password", auth.PasswordHandler(db))
	protected("/api/families", family.Handler(db))
	protected("/api/users", user.Handler(db))
	protected("/api/users/reset-password", user.ResetPasswordHandler(db))
	protected("/api/family-users", family.MembersHandler(db))
	protected("/api/hours", hours.Handler(db))
	protected("/api/sessions", session.Handler(db))
	protected("/api/state", state.Handler(db))
	protected("/api/pages/", query.Handler(db))
	for _, r := range []string{"lessons", "bookings", "rackets", "skills"} {
		protected("/api/"+r, records.CollectionHandler(db, r))
		protected("/api/"+r+"/", records.ItemHandler(db, r))
	}

	mux.Handle("/", static.WithHeaders(static.Handler(webRootFS)))

	return middleware.CORS(mux)
}
