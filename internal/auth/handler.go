package auth

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"strings"
	"time"

	"tennis-journal/internal/httpx"
	"tennis-journal/internal/model"
	"tennis-journal/internal/skill"
)

type credentials struct {
	Username    string `json:"username"`
	Password    string `json:"password"`
	DisplayName string `json:"displayName"`
	FamilyName  string `json:"familyName"`
}

func countUsers(ctx context.Context, db *sql.DB) (int, error) {
	var n int
	err := db.QueryRowContext(ctx, `SELECT count(*) FROM users`).Scan(&n)
	return n, err
}

// StatusHandler 用于前端判断：要初始化、要登录，还是已经登录。
func StatusHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()

		n, err := countUsers(ctx, db)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		out := map[string]interface{}{"needSetup": n == 0, "authed": false, "me": nil}

		c, cerr := r.Cookie(SessionCookie)
		if cerr == nil {
			if u, err := LookupSession(ctx, db, c.Value); err == nil && u != nil {
				out["authed"] = true
				out["me"] = u
			}
		}
		httpx.WriteJSON(w, http.StatusOK, out)
	}
}

// SetupHandler 只在系统还没有任何用户时可用：创建第一个超级管理员。
// 超级管理员是平台账号，不隶属于任何家庭；家庭由他在后台另行创建。
func SetupHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()

		n, err := countUsers(ctx, db)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		if n > 0 {
			httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("系统已完成初始化，请直接登录"))
			return
		}
		var in credentials
		if !httpx.DecodeJSON(w, r, &in) {
			return
		}
		in.Username = strings.ToLower(strings.TrimSpace(in.Username))
		if in.Username == "" || len(in.Password) < 6 {
			httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("用户名必填，密码至少 6 位"))
			return
		}
		if in.DisplayName == "" {
			in.DisplayName = in.Username
		}
		hash, err := HashPassword(in.Password)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}

		userID := "usr-" + NewToken()[:12]
		if _, err := db.ExecContext(ctx,
			`INSERT INTO users (id,family_id,username,display_name,role,pass_hash)
			 VALUES ($1,NULL,$2,$3,'super',$4)`,
			userID, in.Username, in.DisplayName, hash); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		if err := skill.Seed(ctx, db); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		token, err := createSession(ctx, db, userID)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		setSessionCookie(w, token)
		httpx.WriteJSON(w, http.StatusCreated, map[string]interface{}{
			"ok": true,
			"me": &model.User{ID: userID, Username: in.Username, DisplayName: in.DisplayName,
				Role: "super"},
		})
	}
}

func LoginHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()

		var in credentials
		if !httpx.DecodeJSON(w, r, &in) {
			return
		}
		in.Username = strings.ToLower(strings.TrimSpace(in.Username))

		var u model.User
		var famID, famName sql.NullString
		var hash string
		err := db.QueryRowContext(ctx, `
			SELECT u.id, u.username, u.display_name, u.role, u.family_id, f.name, u.total_hours, u.pass_hash
			FROM users u LEFT JOIN families f ON f.id = u.family_id
			WHERE u.username = $1`, in.Username).
			Scan(&u.ID, &u.Username, &u.DisplayName, &u.Role, &famID, &famName, &u.TotalHours, &hash)
		if err == sql.ErrNoRows {
			httpx.WriteError(w, http.StatusUnauthorized, fmt.Errorf("用户名或密码不正确"))
			return
		}
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		u.FamilyID = famID.String
		u.FamilyName = famName.String
		if !verifyPassword(in.Password, hash) {
			httpx.WriteError(w, http.StatusUnauthorized, fmt.Errorf("用户名或密码不正确"))
			return
		}
		token, err := createSession(ctx, db, u.ID)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		setSessionCookie(w, token)
		httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "me": &u})
	}
}

func LogoutHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
		defer cancel()
		if c, err := r.Cookie(SessionCookie); err == nil {
			_, _ = db.ExecContext(ctx, `DELETE FROM sessions WHERE token=$1`, c.Value)
		}
		clearSessionCookie(w)
		httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{"ok": true})
	}
}

// PasswordHandler 修改当前登录用户的密码。
func PasswordHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := CurrentUser(r)
		if u == nil {
			httpx.WriteError(w, http.StatusUnauthorized, fmt.Errorf("请先登录"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()

		var in struct {
			OldPassword string `json:"oldPassword"`
			NewPassword string `json:"newPassword"`
		}
		if !httpx.DecodeJSON(w, r, &in) {
			return
		}
		if len(in.NewPassword) < 6 {
			httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("新密码至少 6 位"))
			return
		}
		var cur string
		if err := db.QueryRowContext(ctx, `SELECT pass_hash FROM users WHERE id=$1`, u.ID).Scan(&cur); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		if !verifyPassword(in.OldPassword, cur) {
			httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("当前密码不正确"))
			return
		}
		hash, err := HashPassword(in.NewPassword)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		if _, err := db.ExecContext(ctx, `UPDATE users SET pass_hash=$1 WHERE id=$2`, hash, u.ID); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		// 其他设备上的会话失效，当前会话保留
		if c, err := r.Cookie(SessionCookie); err == nil {
			_, _ = db.ExecContext(ctx, `DELETE FROM sessions WHERE user_id=$1 AND token<>$2`, u.ID, c.Value)
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{"ok": true})
	}
}
