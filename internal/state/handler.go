package state

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"time"

	"tennis-journal/internal/auth"
	"tennis-journal/internal/httpx"
)

func Handler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		sc := auth.ScopeOf(r)

		switch r.Method {
		case http.MethodGet:
			st, err := Read(ctx, db, sc)
			if err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			httpx.WriteJSON(w, http.StatusOK, st)

		case http.MethodPut:
			// 整包替换（导入 / 清空 / 演示数据）只对超级管理员开放，
			// 普通家庭成员没有「数据与连接」页面，也不应该整包覆盖数据库。
			if sc.Me == nil || sc.Me.Role != "super" {
				httpx.WriteError(w, http.StatusForbidden, fmt.Errorf("只有超级管理员可以导入或清空数据"))
				return
			}
			var st State
			if !httpx.DecodeJSON(w, r, &st) {
				return
			}
			st.ensureSlices()
			if err := applyStateFor(ctx, db, st, sc); err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{
				"ok":       true,
				"lessons":  len(st.Lessons),
				"bookings": len(st.Bookings),
				"rackets":  len(st.Rackets),
				"skills":   len(st.Skills),
			})

		default:
			httpx.WriteError(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
		}
	}
}
