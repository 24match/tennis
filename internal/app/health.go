package app

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"time"

	"tennis-journal/internal/database"
	"tennis-journal/internal/httpx"
)

func healthHandler(db *sql.DB, appVersion string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		defer cancel()

		var version string
		if err := db.QueryRowContext(ctx, `SELECT version()`).Scan(&version); err != nil {
			httpx.WriteError(w, http.StatusServiceUnavailable, fmt.Errorf("数据库不可用：%w", err))
			return
		}
		counts, err := database.TableCounts(ctx, db)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"status":      "ok",
			"app_version": appVersion,
			"database":    database.ShortVersion(version),
			"server_time": time.Now().Format("2006-01-02 15:04:05"),
			"counts":      counts,
		})
	}
}
