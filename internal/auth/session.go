package auth

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"fmt"
	"net/http"
	"time"

	"tennis-journal/internal/model"
)

const (
	SessionCookie = "tj_session"
	sessionTTL    = 30 * 24 * time.Hour
)

func NewToken() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("t%x", time.Now().UnixNano())
	}
	return hex.EncodeToString(b)
}

func createSession(ctx context.Context, db *sql.DB, userID string) (string, error) {
	token := NewToken()
	_, err := db.ExecContext(ctx,
		`INSERT INTO sessions (token, user_id, expires_at) VALUES ($1,$2,$3)`,
		token, userID, time.Now().Add(sessionTTL))
	return token, err
}

func setSessionCookie(w http.ResponseWriter, token string) {
	http.SetCookie(w, &http.Cookie{
		Name:     SessionCookie,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(sessionTTL.Seconds()),
	})
}

func clearSessionCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     SessionCookie,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
}

// LookupSession 用 cookie 里的 token 换取用户。
// 超级管理员不属于任何家庭，family_id 为 NULL，所以这里必须用 LEFT JOIN。
func LookupSession(ctx context.Context, db *sql.DB, token string) (*model.User, error) {
	if token == "" {
		return nil, nil
	}
	var u model.User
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
