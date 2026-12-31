package session

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"time"

	"tennis-journal/internal/auth"
	"tennis-journal/internal/httpx"
)

// Handler 合并录入课程与场地：在同一事务里写入场地记录（bookings）
// 与课程记录（lessons），课程会自动关联本次场地；任何一步失败整体回滚。
//
//	POST /api/sessions  { booking, lesson?, deleteLessonId? }

func Handler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			httpx.WriteError(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		sc := auth.ScopeOf(r)

		var in sessionInput
		if !httpx.DecodeJSON(w, r, &in) {
			return
		}

		out, status, err := save(ctx, db, sc, in)
		if err != nil {
			httpx.WriteError(w, status, err)
			return
		}
		httpx.WriteJSON(w, status, out)
	}
}
