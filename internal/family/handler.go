package family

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
	"tennis-journal/internal/user"
)

func Handler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := auth.CurrentUser(r)
		if u == nil || u.Role != "super" {
			httpx.WriteError(w, http.StatusForbidden, fmt.Errorf("只有超级管理员可以管理家庭"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()

		if r.Method == http.MethodGet {
			out, err := List(ctx, db)
			if err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			httpx.WriteJSON(w, http.StatusOK, out)
			return
		}

		if r.Method == http.MethodPost {
			var in struct {
				Name string `json:"name"`
			}
			if !httpx.DecodeJSON(w, r, &in) {
				return
			}
			in.Name = strings.TrimSpace(in.Name)
			if in.Name == "" {
				httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("家庭名称必填"))
				return
			}
			f := model.Family{ID: "fam-" + auth.NewToken()[:12], Name: in.Name}
			if _, err := db.ExecContext(ctx, `INSERT INTO families (id,name) VALUES ($1,$2)`, f.ID, f.Name); err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			httpx.WriteJSON(w, http.StatusCreated, f)
			return
		}

		if r.Method == http.MethodDelete {
			id := strings.TrimSpace(r.URL.Query().Get("id"))
			if id == "" {
				httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("缺少家庭 id"))
				return
			}
			if id == u.FamilyID {
				httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("不能删除自己所在的家"))
				return
			}
			if status, err := remove(ctx, db, id); err != nil {
				httpx.WriteError(w, status, err)
				return
			}
			httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "deleted": id})
			return
		}
		httpx.WriteError(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
	}
}

// MembersHandler 返回当前家庭的用户列表（只读），供「同行 / 约球对象」下拉选择。
// 普通成员只能看到自己所在家庭的成员；超级管理员需先选定家庭，未选时返回空列表。
func MembersHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := auth.CurrentUser(r)
		if u == nil {
			httpx.WriteError(w, http.StatusUnauthorized, fmt.Errorf("请先登录"))
			return
		}
		if r.Method != http.MethodGet {
			httpx.WriteError(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()
		sc := auth.ScopeOf(r)
		out, err := user.Members(ctx, db, sc.Family)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		httpx.WriteJSON(w, http.StatusOK, out)
	}
}
