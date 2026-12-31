package family

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
)

func remove(ctx context.Context, db *sql.DB, id string) (int, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return http.StatusInternalServerError, err
	}
	defer tx.Rollback()
	// 先清业务记录，再删家庭（users 走外键级联）
	if _, err := tx.ExecContext(ctx,
		`DELETE FROM lesson_skills WHERE lesson_id IN (SELECT id FROM lessons WHERE family_id=$1)`, id); err != nil {
		return http.StatusInternalServerError, err
	}
	for _, t := range []string{"lessons", "bookings", "rackets"} {
		if _, err := tx.ExecContext(ctx, `DELETE FROM `+t+` WHERE family_id=$1`, id); err != nil {
			return http.StatusInternalServerError, err
		}
	}
	res, err := tx.ExecContext(ctx, `DELETE FROM families WHERE id=$1`, id)
	if err != nil {
		return http.StatusInternalServerError, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return http.StatusNotFound, fmt.Errorf("家庭不存在")
	}
	if err := tx.Commit(); err != nil {
		return http.StatusInternalServerError, err
	}
	return http.StatusOK, nil
}
