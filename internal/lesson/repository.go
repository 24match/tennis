package lesson

import (
	"context"
	"fmt"

	"tennis-journal/internal/database"
	"tennis-journal/internal/model"
)

func Upsert(ctx context.Context, q database.Execer, l model.Lesson) error {
	// 课程费用已迁移到教练学时账户，保留数据库字段只为兼容旧数据结构。
	l.Cost = 0
	result, err := q.ExecContext(ctx, `
		INSERT INTO lessons (id, lesson_date, start_time, kind, coach, duration_min, cost,
		                     booking_id, mood, notes, next_focus, count_hours, created_at, family_id, user_id, hours_account_id)
		VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::timestamptz,$14,$15,$16)
		ON CONFLICT (id) DO UPDATE SET
			lesson_date=EXCLUDED.lesson_date, start_time=EXCLUDED.start_time,
			kind=EXCLUDED.kind, coach=EXCLUDED.coach, duration_min=EXCLUDED.duration_min,
			cost=EXCLUDED.cost, booking_id=EXCLUDED.booking_id, mood=EXCLUDED.mood,
			notes=EXCLUDED.notes, next_focus=EXCLUDED.next_focus, count_hours=EXCLUDED.count_hours,
			hours_account_id=EXCLUDED.hours_account_id, updated_at=now()
			WHERE lessons.family_id=EXCLUDED.family_id AND lessons.user_id=EXCLUDED.user_id`,
		l.ID, database.DateOrToday(l.Date), l.Time, l.Kind, l.Coach, l.Duration, l.Cost,
		l.BookingID, l.Mood, l.Notes, l.NextFocus, l.CountHours, database.TsOrNow(l.CreatedAt), l.FamilyID, l.UserID, l.HoursAccountID)
	if err != nil {
		return err
	}
	if n, err := result.RowsAffected(); err != nil {
		return err
	} else if n != 1 {
		return fmt.Errorf("课程归属不匹配")
	}
	if _, err := q.ExecContext(ctx, `DELETE FROM lesson_skills WHERE lesson_id=$1`, l.ID); err != nil {
		return err
	}
	for i, s := range l.Skills {
		if _, err := q.ExecContext(ctx, `
			INSERT INTO lesson_skills (lesson_id, row_order, skill_id, skill_name, level, note)
			VALUES ($1,$2,$3,$4,$5,$6)
			ON CONFLICT (lesson_id, row_order) DO UPDATE SET
				skill_id=EXCLUDED.skill_id, skill_name=EXCLUDED.skill_name,
				level=EXCLUDED.level, note=EXCLUDED.note`,
			l.ID, i, s.SkillID, s.Name, s.Level, s.Note); err != nil {
			return err
		}
	}
	return nil
}
