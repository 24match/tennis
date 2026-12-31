package state

import (
	"context"
	"database/sql"

	"tennis-journal/internal/access"
	"tennis-journal/internal/family"
	"tennis-journal/internal/hours"
	"tennis-journal/internal/model"
)

// Read 按范围读取数据，并同时算出「我的」与「家庭」两套汇总。
func Read(ctx context.Context, db *sql.DB, sc access.Scope) (State, error) {
	st := State{Version: 1, Me: sc.Me}
	st.ensureSlices()
	if sc.Me == nil {
		return st, nil
	}

	// 动作库（技术大类）是全系统共用的字典，不做家庭隔离
	rows, err := db.QueryContext(ctx, `SELECT id,name,category,target_level,note,sort_order FROM skills ORDER BY sort_order,name`)
	if err != nil {
		return st, err
	}
	for rows.Next() {
		var s model.Skill
		if err := rows.Scan(&s.ID, &s.Name, &s.Category, &s.Target, &s.Note, &s.Order); err != nil {
			rows.Close()
			return st, err
		}
		st.Skills = append(st.Skills, s)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return st, err
	}

	// 家庭列表（仅超级管理员需要，用于切换视图）
	if sc.Me.Role == "super" {
		st.Families, err = family.List(ctx, db)
		if err != nil {
			return st, err
		}
	}
	famTotals := model.Totals{}
	mine := model.Totals{}
	lessonIndex := map[string]int{}
	// 按「用户 + 教练」累计已消耗学时（分钟）与课程数，供教练学时账户使用
	usedByKey := map[string]int{}
	cntByKey := map[string]int{}

	// 课程
	rows, err = db.QueryContext(ctx, `SELECT id,
		to_char(lesson_date,'YYYY-MM-DD'), start_time, kind, coach, duration_min, cost::float8,
		booking_id, mood, notes, next_focus, to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
		family_id, user_id, count_hours, hours_account_id
		FROM lessons ORDER BY lesson_date DESC, created_at DESC`)
	if err != nil {
		return st, err
	}
	for rows.Next() {
		var l model.Lesson
		if err := rows.Scan(&l.ID, &l.Date, &l.Time, &l.Kind, &l.Coach, &l.Duration, &l.Cost,
			&l.BookingID, &l.Mood, &l.Notes, &l.NextFocus, &l.CreatedAt,
			&l.FamilyID, &l.UserID, &l.CountHours, &l.HoursAccountID); err != nil {
			rows.Close()
			return st, err
		}
		l.Skills = []model.LessonSkill{}
		// 体验课强制不计学时；其余按用户勾选决定是否消耗对应教练的学时
		if key := hours.LessonHoursKey(l); key != "" {
			usedByKey[key] += l.Duration
			cntByKey[key]++
		}
		if sc.FamilyMatches(l.FamilyID) {
			famTotals.Lessons++
			famTotals.Minutes += l.Duration
			famTotals.LessonCost += l.Cost
		}
		if l.UserID == sc.Me.ID {
			mine.Lessons++
			mine.Minutes += l.Duration
			mine.LessonCost += l.Cost
		}
		if sc.DetailVisible(l.FamilyID, l.UserID) {
			lessonIndex[l.ID] = len(st.Lessons)
			st.Lessons = append(st.Lessons, l)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return st, err
	}

	// 课程里的技术大类明细（只取可见课程的）
	rows, err = db.QueryContext(ctx, `SELECT lesson_id, skill_id, skill_name, level, note
		FROM lesson_skills ORDER BY lesson_id, row_order`)
	if err != nil {
		return st, err
	}
	for rows.Next() {
		var lid string
		var s model.LessonSkill
		if err := rows.Scan(&lid, &s.SkillID, &s.Name, &s.Level, &s.Note); err != nil {
			rows.Close()
			return st, err
		}
		if i, ok := lessonIndex[lid]; ok {
			st.Lessons[i].Skills = append(st.Lessons[i].Skills, s)
		}
	}
	rows.Close()

	// 场地记录
	rows, err = db.QueryContext(ctx, `SELECT id,
		to_char(play_date,'YYYY-MM-DD'), name, court_type, surface, city, address, map_url,
		time_slot, duration_min, cost::float8, status, partners, notes,
		to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS"Z"'), family_id, user_id, synced_from, partner_user_id
		FROM bookings ORDER BY play_date DESC, created_at DESC`)
	if err != nil {
		return st, err
	}
	for rows.Next() {
		var b model.Booking
		if err := rows.Scan(&b.ID, &b.Date, &b.Name, &b.Type, &b.Surface, &b.City, &b.Address,
			&b.MapURL, &b.TimeSlot, &b.Duration, &b.Cost, &b.Status, &b.Partners, &b.Notes,
			&b.CreatedAt, &b.FamilyID, &b.UserID, &b.SyncedFrom, &b.PartnerUserID); err != nil {
			rows.Close()
			return st, err
		}
		// 同步副本只计入家人自己的明细与个人统计；家庭合计由原始场地记录统计一次
		if b.Status != "cancelled" && b.SyncedFrom == "" && sc.FamilyMatches(b.FamilyID) {
			famTotals.Bookings++
			famTotals.BookingCost += b.Cost
		}
		if b.Status != "cancelled" && b.UserID == sc.Me.ID {
			mine.Bookings++
			mine.BookingCost += b.Cost
		}
		if sc.DetailVisible(b.FamilyID, b.UserID) {
			st.Bookings = append(st.Bookings, b)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return st, err
	}

	// 装备
	rows, err = db.QueryContext(ctx, `SELECT id,
		to_char(buy_date,'YYYY-MM-DD'), brand, model, cost::float8, shop, strings, notes,
		to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS"Z"'), family_id, user_id, category
		FROM rackets ORDER BY buy_date DESC, created_at DESC`)
	if err != nil {
		return st, err
	}
	for rows.Next() {
		var r model.Racket
		if err := rows.Scan(&r.ID, &r.BuyDate, &r.Brand, &r.Model, &r.Cost, &r.Shop,
			&r.Strings, &r.Notes, &r.CreatedAt, &r.FamilyID, &r.UserID, &r.Category); err != nil {
			rows.Close()
			return st, err
		}
		if sc.FamilyMatches(r.FamilyID) {
			famTotals.Rackets++
			famTotals.RacketCost += r.Cost
		}
		if r.UserID == sc.Me.ID {
			mine.Rackets++
			mine.RacketCost += r.Cost
		}
		if sc.DetailVisible(r.FamilyID, r.UserID) {
			st.Rackets = append(st.Rackets, r)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return st, err
	}

	summary, err := hours.ReadSummary(ctx, db, sc, usedByKey, cntByKey)
	if err != nil {
		return st, err
	}
	st.Hours = summary
	// 总花费按实际充值口径统计。旧课程费用字段保留用于兼容历史数据，
	// 但不再进入总和，避免充值后再次重复计算课程费用。
	famTotals.HoursCost, err = hours.ReadCost(ctx, db, sc)
	if err != nil {
		return st, err
	}
	for _, acc := range summary.Family {
		if acc.UserID == sc.Me.ID {
			mine.HoursCost += acc.TotalCost
		}
	}
	famTotals.Spend = famTotals.BookingCost + famTotals.HoursCost + famTotals.RacketCost
	mine.Spend = mine.BookingCost + mine.HoursCost + mine.RacketCost

	sum := model.Summary{
		FamilyID:   sc.Family,
		FamilyName: sc.Me.FamilyName,
		Mine:       mine,
		Family:     famTotals,
	}
	if sc.Me.Role != "super" {
		sum.Scope = "own"
		sum.ScopeLabel = "我 + 家庭合计"
	} else if sc.Family == "" {
		sum.Scope = "all"
		sum.ScopeLabel = "全部家庭"
		sum.FamilyName = "全部家庭"
	} else {
		sum.Scope = "family"
		for _, f := range st.Families {
			if f.ID == sc.Family {
				sum.ScopeLabel = f.Name
				sum.FamilyName = f.Name
				sum.Members = f.Members
				break
			}
		}
	}
	st.Summary = sum
	// 导出备份需要原始学时账户记录（可见范围内）
	for _, acc := range summary.Family {
		if sc.DetailVisible(acc.FamilyID, acc.UserID) {
			st.CoachHours = append(st.CoachHours, acc.CoachHour)
		}
	}
	return st, nil
}
