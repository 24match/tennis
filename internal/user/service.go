package user

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"

	"tennis-journal/internal/auth"
)

func resetPassword(ctx context.Context, db *sql.DB, id string) (string, int, error) {
	var username string
	if err := db.QueryRowContext(ctx, `SELECT username FROM users WHERE id=$1`, id).Scan(&username); err != nil {
		if err == sql.ErrNoRows {
			return "", http.StatusNotFound, fmt.Errorf("用户不存在")
		}
		return "", http.StatusInternalServerError, err
	}
	hash, err := auth.HashPassword(defaultResetPassword)
	if err != nil {
		return "", http.StatusInternalServerError, err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return "", http.StatusInternalServerError, err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `UPDATE users SET pass_hash=$1 WHERE id=$2`, hash, id); err != nil {
		return "", http.StatusInternalServerError, err
	}
	// 重置后旧密码和该账号已登录的设备一起失效
	if _, err := tx.ExecContext(ctx, `DELETE FROM sessions WHERE user_id=$1`, id); err != nil {
		return "", http.StatusInternalServerError, err
	}
	if err := tx.Commit(); err != nil {
		return "", http.StatusInternalServerError, err
	}
	return username, http.StatusOK, nil
}
