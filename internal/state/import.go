package state

import (
	"context"
	"database/sql"
	"fmt"

	"tennis-journal/internal/access"
	"tennis-journal/internal/booking"
	"tennis-journal/internal/hours"
	"tennis-journal/internal/lesson"
	"tennis-journal/internal/racket"
	"tennis-journal/internal/skill"
)

func applyStateFor(ctx context.Context, db *sql.DB, st State, sc access.Scope) error {
	if sc.Me == nil {
		return fmt.Errorf("未登录")
	}
	if sc.Me.Role != "super" {
		return fmt.Errorf("只有超级管理员可以导入或清空数据")
	}
	// 超级管理员不属于任何家庭：录入/导入前必须先选中一个家庭，
	// 否则写入的记录会没有家庭归属（清空操作不受此限制）。
	if sc.Family == "" &&
		(len(st.Lessons) > 0 || len(st.Bookings) > 0 || len(st.Rackets) > 0 || len(st.CoachHours) > 0) {
		return fmt.Errorf("请先在上方选择一个家庭，再导入数据")
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	// 只清空当前用户可见范围内的数据，不会影响其他家庭
	sameFamily := sc.Family
	if sc.Family == "" {
		for _, stmt := range []string{
			`DELETE FROM lesson_skills`,
			`DELETE FROM lessons`, `DELETE FROM bookings`, `DELETE FROM rackets`,
			`DELETE FROM coach_hours`,
		} {
			if _, err := tx.ExecContext(ctx, stmt); err != nil {
				return err
			}
		}
	} else {
		for _, t := range []string{"lessons", "bookings", "rackets", "coach_hours"} {
			if _, err := tx.ExecContext(ctx,
				`DELETE FROM `+t+` WHERE family_id=$1`, sameFamily); err != nil {
				return err
			}
		}
		if _, err := tx.ExecContext(ctx,
			`DELETE FROM lesson_skills WHERE lesson_id NOT IN (SELECT id FROM lessons)`); err != nil {
			return err
		}
	}

	for _, s := range st.Skills {
		if err := skill.Upsert(ctx, tx, s); err != nil {
			return err
		}
	}
	// 恢复家庭备份时保留各条记录的归属，演示数据默认归导入人。
	restoreOwner := func(uid string) (string, error) {
		if uid == "" || uid == sc.Me.ID {
			return sc.Me.ID, nil
		}
		var ok bool
		err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE id=$1 AND family_id=$2)`, uid, sameFamily).Scan(&ok)
		if err != nil {
			return "", err
		}
		if !ok {
			return "", fmt.Errorf("备份中的成员不属于当前家庭")
		}
		return uid, nil
	}
	for _, l := range st.Lessons {
		l.FamilyID = sameFamily
		l.UserID, err = restoreOwner(l.UserID)
		if err != nil {
			return err
		}
		if err := lesson.Upsert(ctx, tx, l); err != nil {
			return err
		}
	}
	for _, b := range st.Bookings {
		b.FamilyID = sameFamily
		b.UserID, err = restoreOwner(b.UserID)
		if err != nil {
			return err
		}
		if err := booking.Upsert(ctx, tx, b); err != nil {
			return err
		}
	}
	for _, r := range st.Rackets {
		r.FamilyID = sameFamily
		r.UserID, err = restoreOwner(r.UserID)
		if err != nil {
			return err
		}
		if err := racket.Upsert(ctx, tx, r); err != nil {
			return err
		}
	}
	for _, c := range st.CoachHours {
		c.FamilyID = sameFamily
		c.UserID, err = restoreOwner(c.UserID)
		if err != nil {
			return err
		}
		if err := hours.Insert(ctx, tx, c); err != nil {
			return err
		}
	}
	return tx.Commit()
}
