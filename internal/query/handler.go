package query

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"tennis-journal/internal/access"
	"tennis-journal/internal/auth"
	"tennis-journal/internal/dashboard"
	"tennis-journal/internal/httpx"
)

func Handler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" {
			httpx.WriteError(w, 405, fmt.Errorf("仅支持查询"))
			return
		}
		sc := auth.ScopeOf(r)
		ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
		defer cancel()
		q := r.URL.Query()
		resource := strings.TrimPrefix(r.URL.Path, "/api/pages/")
		var result any
		var err error
		switch resource {
		case "same-day":
			if _, e := time.Parse("2006-01-02", q.Get("date")); e != nil {
				httpx.WriteError(w, 400, fmt.Errorf("日期无效"))
				return
			}
			owner := sc.Me.ID
			if sc.Me.Role == "super" && q.Get("owner") != "" {
				owner = q.Get("owner")
			}
			var exists bool
			err = db.QueryRowContext(ctx, access.VisibleSQL+`SELECT EXISTS(SELECT 1 FROM b WHERE play_date=$4::date AND status<>'cancelled' AND user_id=$5 AND id<>$6)
    OR EXISTS(SELECT 1 FROM l WHERE lesson_date=$4::date AND user_id=$5 AND id<>$7)`,
				append(access.ScopeArgs(sc), q.Get("date"), owner, q.Get("booking"), q.Get("lesson"))...).Scan(&exists)
			result = map[string]bool{"exists": exists}
		case "dashboard":
			if _, e := time.Parse("2006-01-02", q.Get("today")); e != nil {
				httpx.WriteError(w, 400, fmt.Errorf("日期无效"))
				return
			}
			var data json.RawMessage
			data, err = dashboard.Read(ctx, db, sc, q.Get("today"))
			result = map[string]any{"me": sc.Me, "metrics": data}
		default:
			page, e := strconv.Atoi(q.Get("page"))
			if e != nil || page < 1 || page > 100000000 {
				httpx.WriteError(w, 400, fmt.Errorf("页码无效"))
				return
			}
			spec, e := listSpec(resource, q)
			if e != nil {
				httpx.WriteError(w, 400, e)
				return
			}
			result, err = readPage(ctx, db, sc, spec, page)
		}
		if err != nil {
			httpx.WriteError(w, 500, fmt.Errorf("读取列表失败：%w", err))
			return
		}
		httpx.WriteJSON(w, 200, result)
	}
}
