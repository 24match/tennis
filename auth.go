package main

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"
)

/* ================= 密码哈希（PBKDF2-HMAC-SHA256，仅用标准库） ================= */

const (
	pbkdf2Iter           = 120000
	pbkdf2KeyLen         = 32
	sessionCookie        = "tj_session"
	sessionTTL           = 30 * 24 * time.Hour
	defaultResetPassword = "123456"
)

func pbkdf2Key(password, salt []byte, iter, keyLen int) []byte {
	prf := hmac.New(sha256.New, password)
	hLen := prf.Size()
	blocks := (keyLen + hLen - 1) / hLen
	out := make([]byte, 0, blocks*hLen)
	buf := make([]byte, 4)
	for block := 1; block <= blocks; block++ {
		prf.Reset()
		prf.Write(salt)
		buf[0] = byte(block >> 24)
		buf[1] = byte(block >> 16)
		buf[2] = byte(block >> 8)
		buf[3] = byte(block)
		prf.Write(buf)
		u := prf.Sum(nil)
		t := make([]byte, len(u))
		copy(t, u)
		for i := 1; i < iter; i++ {
			prf.Reset()
			prf.Write(u)
			u = prf.Sum(nil)
			for j := range t {
				t[j] ^= u[j]
			}
		}
		out = append(out, t...)
	}
	return out[:keyLen]
}

// hashPassword 返回 pbkdf2$sha256$迭代次数$盐$哈希
func hashPassword(pw string) (string, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	key := pbkdf2Key([]byte(pw), salt, pbkdf2Iter, pbkdf2KeyLen)
	return fmt.Sprintf("pbkdf2$sha256$%d$%s$%s", pbkdf2Iter,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(key)), nil
}

func verifyPassword(pw, stored string) bool {
	parts := strings.Split(stored, "$")
	if len(parts) != 5 || parts[0] != "pbkdf2" || parts[1] != "sha256" {
		return false
	}
	iter, err := strconv.Atoi(parts[2])
	if err != nil || iter <= 0 {
		return false
	}
	salt, err := base64.RawStdEncoding.DecodeString(parts[3])
	if err != nil {
		return false
	}
	want, err := base64.RawStdEncoding.DecodeString(parts[4])
	if err != nil {
		return false
	}
	got := pbkdf2Key([]byte(pw), salt, iter, len(want))
	return subtle.ConstantTimeCompare(got, want) == 1
}

/* ================= 会话 ================= */

func newToken() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("t%x", time.Now().UnixNano())
	}
	return hex.EncodeToString(b)
}

func createSession(ctx context.Context, db *sql.DB, userID string) (string, error) {
	token := newToken()
	_, err := db.ExecContext(ctx,
		`INSERT INTO sessions (token, user_id, expires_at) VALUES ($1,$2,$3)`,
		token, userID, time.Now().Add(sessionTTL))
	return token, err
}

func setSessionCookie(w http.ResponseWriter, token string) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(sessionTTL.Seconds()),
	})
}

func clearSessionCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
}

// lookupSession 用 cookie 里的 token 换取用户。
// 超级管理员不属于任何家庭，family_id 为 NULL，所以这里必须用 LEFT JOIN。
func lookupSession(ctx context.Context, db *sql.DB, token string) (*User, error) {
	if token == "" {
		return nil, nil
	}
	var u User
	var famID, famName sql.NullString
	err := db.QueryRowContext(ctx, `
		SELECT u.id, u.username, u.display_name, u.role, u.family_id, f.name, u.total_hours
		FROM sessions s
		JOIN users u ON u.id = s.user_id
		LEFT JOIN families f ON f.id = u.family_id
		WHERE s.token = $1 AND s.expires_at > now()`, token).
		Scan(&u.ID, &u.Username, &u.DisplayName, &u.Role, &famID, &famName, &u.TotalHours)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	u.FamilyID = famID.String
	u.FamilyName = famName.String
	return &u, nil
}

type ctxKey int

const userCtxKey ctxKey = 1

// requireAuth 拦截未登录请求，并把当前用户放进 context。
func requireAuth(db *sql.DB, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()
		c, err := r.Cookie(sessionCookie)
		token := ""
		if err == nil {
			token = c.Value
		}
		u, err := lookupSession(ctx, db, token)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		if u == nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "请先登录", "code": "unauthorized"})
			return
		}
		next(w, r.WithContext(context.WithValue(r.Context(), userCtxKey, u)))
	}
}

func currentUser(r *http.Request) *User {
	if u, ok := r.Context().Value(userCtxKey).(*User); ok {
		return u
	}
	return nil
}

/* ================= 注册 / 登录 / 登出 ================= */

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

// authStatusHandler 用于前端判断：要初始化、要登录，还是已经登录。
func authStatusHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()

		n, err := countUsers(ctx, db)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		out := map[string]interface{}{"needSetup": n == 0, "authed": false, "me": nil}

		c, cerr := r.Cookie(sessionCookie)
		if cerr == nil {
			if u, err := lookupSession(ctx, db, c.Value); err == nil && u != nil {
				out["authed"] = true
				out["me"] = u
			}
		}
		writeJSON(w, http.StatusOK, out)
	}
}

// setupHandler 只在系统还没有任何用户时可用：创建第一个超级管理员。
// 超级管理员是平台账号，不隶属于任何家庭；家庭由他在后台另行创建。
func setupHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()

		n, err := countUsers(ctx, db)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		if n > 0 {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("系统已完成初始化，请直接登录"))
			return
		}
		var in credentials
		if !decodeJSON(w, r, &in) {
			return
		}
		in.Username = strings.ToLower(strings.TrimSpace(in.Username))
		if in.Username == "" || len(in.Password) < 6 {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("用户名必填，密码至少 6 位"))
			return
		}
		if in.DisplayName == "" {
			in.DisplayName = in.Username
		}
		hash, err := hashPassword(in.Password)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}

		userID := "usr-" + newToken()[:12]
		if _, err := db.ExecContext(ctx,
			`INSERT INTO users (id,family_id,username,display_name,role,pass_hash)
			 VALUES ($1,NULL,$2,$3,'super',$4)`,
			userID, in.Username, in.DisplayName, hash); err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		if err := seedSkills(ctx, db); err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		token, err := createSession(ctx, db, userID)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		setSessionCookie(w, token)
		writeJSON(w, http.StatusCreated, map[string]interface{}{
			"ok": true,
			"me": &User{ID: userID, Username: in.Username, DisplayName: in.DisplayName,
				Role: "super"},
		})
	}
}

func loginHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()

		var in credentials
		if !decodeJSON(w, r, &in) {
			return
		}
		in.Username = strings.ToLower(strings.TrimSpace(in.Username))

		var u User
		var famID, famName sql.NullString
		var hash string
		err := db.QueryRowContext(ctx, `
			SELECT u.id, u.username, u.display_name, u.role, u.family_id, f.name, u.total_hours, u.pass_hash
			FROM users u LEFT JOIN families f ON f.id = u.family_id
			WHERE u.username = $1`, in.Username).
			Scan(&u.ID, &u.Username, &u.DisplayName, &u.Role, &famID, &famName, &u.TotalHours, &hash)
		if err == sql.ErrNoRows {
			writeErr(w, http.StatusUnauthorized, fmt.Errorf("用户名或密码不正确"))
			return
		}
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		u.FamilyID = famID.String
		u.FamilyName = famName.String
		if !verifyPassword(in.Password, hash) {
			writeErr(w, http.StatusUnauthorized, fmt.Errorf("用户名或密码不正确"))
			return
		}
		token, err := createSession(ctx, db, u.ID)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		setSessionCookie(w, token)
		writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "me": &u})
	}
}

func logoutHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
		defer cancel()
		if c, err := r.Cookie(sessionCookie); err == nil {
			_, _ = db.ExecContext(ctx, `DELETE FROM sessions WHERE token=$1`, c.Value)
		}
		clearSessionCookie(w)
		writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true})
	}
}

// passwordHandler 修改当前登录用户的密码。
func passwordHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := currentUser(r)
		if u == nil {
			writeErr(w, http.StatusUnauthorized, fmt.Errorf("请先登录"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()

		var in struct {
			OldPassword string `json:"oldPassword"`
			NewPassword string `json:"newPassword"`
		}
		if !decodeJSON(w, r, &in) {
			return
		}
		if len(in.NewPassword) < 6 {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("新密码至少 6 位"))
			return
		}
		var cur string
		if err := db.QueryRowContext(ctx, `SELECT pass_hash FROM users WHERE id=$1`, u.ID).Scan(&cur); err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		if !verifyPassword(in.OldPassword, cur) {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("当前密码不正确"))
			return
		}
		hash, err := hashPassword(in.NewPassword)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		if _, err := db.ExecContext(ctx, `UPDATE users SET pass_hash=$1 WHERE id=$2`, hash, u.ID); err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		// 其他设备上的会话失效，当前会话保留
		if c, err := r.Cookie(sessionCookie); err == nil {
			_, _ = db.ExecContext(ctx, `DELETE FROM sessions WHERE user_id=$1 AND token<>$2`, u.ID, c.Value)
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true})
	}
}

/* ================= 家庭与成员管理（超级管理员） ================= */

func familiesHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := currentUser(r)
		if u == nil || u.Role != "super" {
			writeErr(w, http.StatusForbidden, fmt.Errorf("只有超级管理员可以管理家庭"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()

		if r.Method == http.MethodGet {
			rows, err := db.QueryContext(ctx, `
				SELECT f.id, f.name,
				       (SELECT count(*) FROM users x WHERE x.family_id=f.id)
				FROM families f ORDER BY f.created_at`)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			defer rows.Close()
			out := []Family{}
			for rows.Next() {
				var f Family
				if err := rows.Scan(&f.ID, &f.Name, &f.Members); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				out = append(out, f)
			}
			writeJSON(w, http.StatusOK, out)
			return
		}

		if r.Method == http.MethodPost {
			var in struct {
				Name string `json:"name"`
			}
			if !decodeJSON(w, r, &in) {
				return
			}
			in.Name = strings.TrimSpace(in.Name)
			if in.Name == "" {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("家庭名称必填"))
				return
			}
			f := Family{ID: "fam-" + newToken()[:12], Name: in.Name}
			if _, err := db.ExecContext(ctx, `INSERT INTO families (id,name) VALUES ($1,$2)`, f.ID, f.Name); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			writeJSON(w, http.StatusCreated, f)
			return
		}

		if r.Method == http.MethodDelete {
			id := strings.TrimSpace(r.URL.Query().Get("id"))
			if id == "" {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("缺少家庭 id"))
				return
			}
			if id == u.FamilyID {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("不能删除自己所在的家"))
				return
			}
			tx, err := db.BeginTx(ctx, nil)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			defer tx.Rollback()
			// 先清业务记录，再删家庭（users 走外键级联）
			if _, err := tx.ExecContext(ctx,
				`DELETE FROM lesson_skills WHERE lesson_id IN (SELECT id FROM lessons WHERE family_id=$1)`, id); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			for _, t := range []string{"lessons", "bookings", "rackets"} {
				if _, err := tx.ExecContext(ctx, `DELETE FROM `+t+` WHERE family_id=$1`, id); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
			}
			res, err := tx.ExecContext(ctx, `DELETE FROM families WHERE id=$1`, id)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			if n, _ := res.RowsAffected(); n == 0 {
				writeErr(w, http.StatusNotFound, fmt.Errorf("家庭不存在"))
				return
			}
			if err := tx.Commit(); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "deleted": id})
			return
		}
		writeErr(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
	}
}

func usersHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := currentUser(r)
		if u == nil || u.Role != "super" {
			writeErr(w, http.StatusForbidden, fmt.Errorf("只有超级管理员可以管理成员"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()

		if r.Method == http.MethodGet {
			fam := r.URL.Query().Get("familyId")
			q := `SELECT u.id, u.username, u.display_name, u.role, u.family_id, COALESCE(f.name,''), u.total_hours
			      FROM users u LEFT JOIN families f ON f.id=u.family_id`
			args := []interface{}{}
			if fam != "" {
				q += ` WHERE u.family_id=$1`
				args = append(args, fam)
			}
			q += ` ORDER BY u.created_at`
			rows, err := db.QueryContext(ctx, q, args...)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			defer rows.Close()
			out := []User{}
			for rows.Next() {
				var x User
				var famID sql.NullString
				if err := rows.Scan(&x.ID, &x.Username, &x.DisplayName, &x.Role, &famID, &x.FamilyName, &x.TotalHours); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				x.FamilyID = famID.String
				out = append(out, x)
			}
			writeJSON(w, http.StatusOK, out)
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
			if !decodeJSON(w, r, &in) {
				return
			}
			in.Username = strings.ToLower(strings.TrimSpace(in.Username))
			in.FamilyID = strings.TrimSpace(in.FamilyID)
			// 超级管理员不属于任何家庭；普通成员必须指定家庭
			isSuperRole := in.Role == "super"
			if in.Username == "" || len(in.Password) < 6 {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("请填写用户名，密码至少 6 位"))
				return
			}
			if !isSuperRole && in.FamilyID == "" {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("请选择成员所属的家庭"))
				return
			}
			role := "member"
			if isSuperRole {
				role = "super"
			}
			if in.DisplayName == "" {
				in.DisplayName = in.Username
			}
			hash, err := hashPassword(in.Password)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			var exists int
			if err := db.QueryRowContext(ctx, `SELECT count(*) FROM users WHERE username=$1`, in.Username).Scan(&exists); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			if exists > 0 {
				writeErr(w, http.StatusConflict, fmt.Errorf("用户名已存在"))
				return
			}
			id := "usr-" + newToken()[:12]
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
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			writeJSON(w, http.StatusCreated, &User{ID: id, Username: in.Username,
				DisplayName: in.DisplayName, Role: role, FamilyID: in.FamilyID})
			return
		}

		if r.Method == http.MethodDelete {
			id := strings.TrimSpace(r.URL.Query().Get("id"))
			if id == "" {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("缺少用户 id"))
				return
			}
			if id == u.ID {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("不能删除当前登录的账号"))
				return
			}
			res, err := db.ExecContext(ctx, `DELETE FROM users WHERE id=$1`, id)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			if n, _ := res.RowsAffected(); n == 0 {
				writeErr(w, http.StatusNotFound, fmt.Errorf("用户不存在"))
				return
			}
			writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "deleted": id})
			return
		}
		writeErr(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
	}
}

// resetUserPasswordHandler 超级管理员把指定用户的密码重置为固定默认值，并让该账号现有会话失效。
func resetUserPasswordHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := currentUser(r)
		if u == nil || u.Role != "super" {
			writeErr(w, http.StatusForbidden, fmt.Errorf("只有超级管理员可以重置密码"))
			return
		}
		if r.Method != http.MethodPost {
			writeErr(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
			return
		}
		var in struct {
			UserID string `json:"userId"`
		}
		if !decodeJSON(w, r, &in) {
			return
		}
		in.UserID = strings.TrimSpace(in.UserID)
		if in.UserID == "" {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("缺少用户 id"))
			return
		}
		if in.UserID == u.ID {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("不能重置当前登录账号的密码，请使用修改密码"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()

		var username string
		if err := db.QueryRowContext(ctx, `SELECT username FROM users WHERE id=$1`, in.UserID).Scan(&username); err != nil {
			if err == sql.ErrNoRows {
				writeErr(w, http.StatusNotFound, fmt.Errorf("用户不存在"))
				return
			}
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		hash, err := hashPassword(defaultResetPassword)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		tx, err := db.BeginTx(ctx, nil)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		defer tx.Rollback()
		if _, err := tx.ExecContext(ctx, `UPDATE users SET pass_hash=$1 WHERE id=$2`, hash, in.UserID); err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		// 重置后旧密码和该账号已登录的设备一起失效
		if _, err := tx.ExecContext(ctx, `DELETE FROM sessions WHERE user_id=$1`, in.UserID); err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		if err := tx.Commit(); err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"ok": true, "username": username, "password": defaultResetPassword,
		})
	}
}

// familyUsersHandler 返回当前家庭的用户列表（只读），供「同行 / 约球对象」下拉选择。
// 普通成员只能看到自己所在家庭的成员；超级管理员需先选定家庭，未选时返回空列表。
func familyUsersHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := currentUser(r)
		if u == nil {
			writeErr(w, http.StatusUnauthorized, fmt.Errorf("请先登录"))
			return
		}
		if r.Method != http.MethodGet {
			writeErr(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()
		sc := scopeOf(r)
		if sc.family == "" {
			writeJSON(w, http.StatusOK, []User{})
			return
		}
		rows, err := db.QueryContext(ctx, `
			SELECT u.id, u.username, u.display_name, u.role, u.family_id, COALESCE(f.name,''), u.total_hours
			FROM users u LEFT JOIN families f ON f.id=u.family_id
			WHERE u.family_id=$1 AND u.role='member'
			ORDER BY u.created_at`, sc.family)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		defer rows.Close()
		out := []User{}
		for rows.Next() {
			var x User
			var famID sql.NullString
			if err := rows.Scan(&x.ID, &x.Username, &x.DisplayName, &x.Role, &famID, &x.FamilyName, &x.TotalHours); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			x.FamilyID = famID.String
			out = append(out, x)
		}
		writeJSON(w, http.StatusOK, out)
	}
}
