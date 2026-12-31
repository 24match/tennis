package user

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

const defaultResetPassword = "123456"

func Handler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := auth.CurrentUser(r)
		if u == nil || u.Role != "super" {
			httpx.WriteError(w, http.StatusForbidden, fmt.Errorf("只有超级管理员可以管理成员"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()

		if r.Method == http.MethodGet {
			fam := r.URL.Query().Get("familyId")
			out, err := list(ctx, db, fam, false)
			if err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			httpx.WriteJSON(w, http.StatusOK, out)
			return
		}

		if r.Method == http.MethodPost {
			var in struct {
				FamilyID    string `json:"familyId"`
				Username    string `json:"username"`
				DisplayName string `json:"displayName"`
				Password    string `json:"password"`
				Role        string `json:"role"`
			}
			if !httpx.DecodeJSON(w, r, &in) {
				return
			}
			in.Username = strings.ToLower(strings.TrimSpace(in.Username))
			in.FamilyID = strings.TrimSpace(in.FamilyID)
			// 超级管理员不属于任何家庭；普通成员必须指定家庭
			isSuperRole := in.Role == "super"
			if in.Username == "" || len(in.Password) < 6 {
				httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("请填写用户名，密码至少 6 位"))
				return
			}
			if !isSuperRole && in.FamilyID == "" {
				httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("请选择成员所属的家庭"))
				return
			}
			role := "member"
			if isSuperRole {
				role = "super"
			}
			if in.DisplayName == "" {
				in.DisplayName = in.Username
			}
			hash, err := auth.HashPassword(in.Password)
			if err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			var exists int
			if err := db.QueryRowContext(ctx, `SELECT count(*) FROM users WHERE username=$1`, in.Username).Scan(&exists); err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			if exists > 0 {
				httpx.WriteError(w, http.StatusConflict, fmt.Errorf("用户名已存在"))
				return
			}
			id := "usr-" + auth.NewToken()[:12]
			var famArg interface{}
			if isSuperRole {
				famArg = nil
				in.FamilyID = ""
			} else {
				famArg = in.FamilyID
			}
			if _, err := db.ExecContext(ctx,
				`INSERT INTO users (id,family_id,username,display_name,role,pass_hash)
				 VALUES ($1,$2,$3,$4,$5,$6)`,
				id, famArg, in.Username, in.DisplayName, role, hash); err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			httpx.WriteJSON(w, http.StatusCreated, &model.User{ID: id, Username: in.Username,
				DisplayName: in.DisplayName, Role: role, FamilyID: in.FamilyID})
			return
		}

		if r.Method == http.MethodDelete {
			id := strings.TrimSpace(r.URL.Query().Get("id"))
			if id == "" {
				httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("缺少用户 id"))
				return
			}
			if id == u.ID {
				httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("不能删除当前登录的账号"))
				return
			}
			res, err := db.ExecContext(ctx, `DELETE FROM users WHERE id=$1`, id)
			if err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			if n, _ := res.RowsAffected(); n == 0 {
				httpx.WriteError(w, http.StatusNotFound, fmt.Errorf("用户不存在"))
				return
			}
			httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "deleted": id})
			return
		}
		httpx.WriteError(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
	}
}

// ResetPasswordHandler 超级管理员把指定用户的密码重置为固定默认值，并让该账号现有会话失效。
func ResetPasswordHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := auth.CurrentUser(r)
		if u == nil || u.Role != "super" {
			httpx.WriteError(w, http.StatusForbidden, fmt.Errorf("只有超级管理员可以重置密码"))
			return
		}
		if r.Method != http.MethodPost {
			httpx.WriteError(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
			return
		}
		var in struct {
			UserID string `json:"userId"`
		}
		if !httpx.DecodeJSON(w, r, &in) {
			return
		}
		in.UserID = strings.TrimSpace(in.UserID)
		if in.UserID == "" {
			httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("缺少用户 id"))
			return
		}
		if in.UserID == u.ID {
			httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("不能重置当前登录账号的密码，请使用修改密码"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()

		username, status, err := resetPassword(ctx, db, in.UserID)
		if err != nil {
			httpx.WriteError(w, status, err)
			return
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{
			"ok": true, "username": username, "password": defaultResetPassword,
		})
	}
}
