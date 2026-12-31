package lesson

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"

	"tennis-journal/internal/model"
)

// SaveTx 在已开启的事务里校验扣减账户并写入课程与动作打分，
// 锁定账户直到课程和动作一起写完。
func SaveTx(ctx context.Context, tx *sql.Tx, l *model.Lesson) (int, error) {
	if l.Duration < 0 {
		return http.StatusBadRequest, fmt.Errorf("课程时长不能为负数")
	}
	if l.HoursAccountID != "" {
		err := tx.QueryRowContext(ctx, `SELECT c.coach FROM coach_hours c JOIN users u ON u.id=c.user_id
			WHERE c.id=$1 AND c.family_id=$2 AND $2<>'' AND (u.family_id=$2 OR u.role='super') FOR SHARE OF c`,
			l.HoursAccountID, l.FamilyID).Scan(&l.Coach)
		if err == sql.ErrNoRows {
			// 账户删除后仍能编辑原课程，不将其转扣给同名教练。
			err = tx.QueryRowContext(ctx, `SELECT coach FROM lessons WHERE id=$1 AND user_id=$2 AND family_id=$3 AND hours_account_id=$4`,
				l.ID, l.UserID, l.FamilyID, l.HoursAccountID).Scan(&l.Coach)
			if err == sql.ErrNoRows {
				return http.StatusForbidden, fmt.Errorf("请选择本家庭的有效学时账户")
			}
		}
		if err != nil {
			return http.StatusInternalServerError, err
		}
	}
	if err := Upsert(ctx, tx, *l); err != nil {
		return http.StatusInternalServerError, err
	}
	return http.StatusOK, nil
}

// 校验扣减账户与课程同属一个家庭，锁定账户直到课程和动作一起写完。
func saveLesson(ctx context.Context, db *sql.DB, l *model.Lesson) (int, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return http.StatusInternalServerError, err
	}
	defer tx.Rollback()
	if status, err := SaveTx(ctx, tx, l); err != nil {
		return status, err
	}
	if err := tx.Commit(); err != nil {
		return http.StatusInternalServerError, err
	}
	return http.StatusOK, nil
}
