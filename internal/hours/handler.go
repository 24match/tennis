package hours

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"strings"
	"time"

	"tennis-journal/internal/auth"
	"tennis-journal/internal/httpx"
	"tennis-journal/internal/model"
)

// Handler 管理「用户 + 教练」的学时账户。
//
//	POST   /api/hours                  新增账户，或带 id 编辑已有账户
//	DELETE /api/hours?id=...           删除一条账户
//
// 普通成员只能操作自己名下的账户；超级管理员可操作当前可见家庭范围内的任意成员。
// 编辑走 UPDATE BY id，避免「改教练名」时误触 INSERT 造成主键冲突；改名会同步更新该用户课程里的教练名。
func Handler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()
		sc := auth.ScopeOf(r)

		switch r.Method {
		case http.MethodPost:
			var in model.CoachHour
			if !httpx.DecodeJSON(w, r, &in) {
				return
			}

			target, status, err := save(ctx, db, sc, &in)
			if err != nil {
				httpx.WriteError(w, status, err)
				return
			}
			httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "userId": target, "coach": in.Coach})

		case http.MethodDelete:
			id := strings.TrimSpace(r.URL.Query().Get("id"))
			if id == "" {
				httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("缺少账户 id"))
				return
			}

			if status, err := remove(ctx, db, sc, id); err != nil {
				httpx.WriteError(w, status, err)
				return
			}
			httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "deleted": id})

		default:
			httpx.WriteError(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
		}
	}
}
