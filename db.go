package main

import (
	"bufio"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"math"
	"net"
	"net/url"
	"os"
	"strings"
	"time"

	_ "github.com/lib/pq"
)

// execer 让同一套写入逻辑既能跑在 *sql.DB 上，也能跑在 *sql.Tx 上。
type execer interface {
	ExecContext(ctx context.Context, query string, args ...interface{}) (sql.Result, error)
}

// loadDotEnv 读取项目根目录下的 .env；已存在的环境变量优先，不会被覆盖。
func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		kv := strings.SplitN(line, "=", 2)
		if len(kv) != 2 {
			continue
		}
		key := strings.TrimSpace(kv[0])
		val := strings.TrimSpace(kv[1])
		val = strings.Trim(val, `"'`)
		if key != "" && os.Getenv(key) == "" {
			_ = os.Setenv(key, val)
		}
	}
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

// dsn 支持两种配置：一条 DATABASE_URL，或标准的 PGHOST/PGPORT/... 变量。
func dsn() string {
	if v := os.Getenv("DATABASE_URL"); v != "" {
		return v
	}
	host := envOr("PGHOST", "localhost")
	port := envOr("PGPORT", "5432")
	user := envOr("PGUSER", "postgres")
	pass := os.Getenv("PGPASSWORD")
	dbname := envOr("PGDATABASE", "tennis_journal")
	sslmode := envOr("PGSSLMODE", "disable")

	u := &url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(user, pass),
		Host:     net.JoinHostPort(host, port),
		Path:     "/" + dbname,
		RawQuery: "sslmode=" + url.QueryEscape(sslmode),
	}
	return u.String()
}

func openDB() (*sql.DB, error) {
	db, err := sql.Open("postgres", dsn())
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(30 * time.Minute)
	ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		db.Close()
		return nil, fmt.Errorf("连接 PostgreSQL 失败：%w", err)
	}
	return db, nil
}

// splitSQL 去掉整行注释后按分号拆句，逐条执行，避免驱动对多语句的差异。
func splitSQL(s string) []string {
	var kept []string
	for _, line := range strings.Split(s, "\n") {
		t := strings.TrimSpace(line)
		if t == "" || strings.HasPrefix(t, "--") {
			continue
		}
		kept = append(kept, line)
	}
	var out []string
	for _, stmt := range strings.Split(strings.Join(kept, "\n"), ";") {
		if strings.TrimSpace(stmt) != "" {
			out = append(out, stmt)
		}
	}
	return out
}

func migrate(ctx context.Context, db *sql.DB) error {
	for _, stmt := range splitSQL(schemaSQL) {
		if _, err := db.ExecContext(ctx, stmt); err != nil {
			return fmt.Errorf("建表失败：%w\nSQL: %s", err, strings.TrimSpace(stmt))
		}
	}
	return nil
}

func dateOrToday(s string) string {
	if t, err := time.Parse("2006-01-02", s); err == nil {
		return t.Format("2006-01-02")
	}
	return time.Now().Format("2006-01-02")
}

func tsOrNow(s string) string {
	if s == "" {
		return time.Now().UTC().Format(time.RFC3339)
	}
	for _, layout := range []string{time.RFC3339Nano, time.RFC3339, "2006-01-02T15:04:05", "2006-01-02 15:04:05"} {
		if t, err := time.Parse(layout, s); err == nil {
			return t.UTC().Format(time.RFC3339)
		}
	}
	return time.Now().UTC().Format(time.RFC3339)
}

/* ---------------- 单行 upsert ---------------- */

func upsertSkill(ctx context.Context, q execer, s Skill) error {
	_, err := q.ExecContext(ctx, `
		INSERT INTO skills (id, name, category, target_level, note, sort_order)
		VALUES ($1,$2,$3,$4,$5,$6)
		ON CONFLICT (id) DO UPDATE SET
			name=EXCLUDED.name, category=EXCLUDED.category,
			target_level=EXCLUDED.target_level, note=EXCLUDED.note,
			sort_order=EXCLUDED.sort_order, updated_at=now()`,
		s.ID, s.Name, s.Category, s.Target, s.Note, s.Order)
	return err
}

func upsertLesson(ctx context.Context, q execer, l Lesson) error {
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
		l.ID, dateOrToday(l.Date), l.Time, l.Kind, l.Coach, l.Duration, l.Cost,
		l.BookingID, l.Mood, l.Notes, l.NextFocus, l.CountHours, tsOrNow(l.CreatedAt), l.FamilyID, l.UserID, l.HoursAccountID)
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

func upsertBooking(ctx context.Context, q execer, b Booking) error {
	_, err := q.ExecContext(ctx, `
		INSERT INTO bookings (id, play_date, name, court_type, surface, city, address,
		                      map_url, time_slot, duration_min, cost, status, partners, notes,
		                      created_at, family_id, user_id, synced_from, partner_user_id)
		VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::timestamptz,$16,$17,$18,$19)
		ON CONFLICT (id) DO UPDATE SET
			play_date=EXCLUDED.play_date, name=EXCLUDED.name, court_type=EXCLUDED.court_type,
			surface=EXCLUDED.surface, city=EXCLUDED.city, address=EXCLUDED.address,
			map_url=EXCLUDED.map_url, time_slot=EXCLUDED.time_slot,
			duration_min=EXCLUDED.duration_min, cost=EXCLUDED.cost, status=EXCLUDED.status,
			partners=EXCLUDED.partners, notes=EXCLUDED.notes,
			family_id=EXCLUDED.family_id, user_id=EXCLUDED.user_id,
			synced_from=EXCLUDED.synced_from, partner_user_id=EXCLUDED.partner_user_id,
			updated_at=now()`,
		b.ID, dateOrToday(b.Date), b.Name, b.Type, b.Surface, b.City, b.Address,
		b.MapURL, b.TimeSlot, b.Duration, b.Cost, b.Status, b.Partners, b.Notes,
		tsOrNow(b.CreatedAt), b.FamilyID, b.UserID, b.SyncedFrom, b.PartnerUserID)
	return err
}

func upsertRacket(ctx context.Context, q execer, r Racket) error {
	if strings.TrimSpace(r.Category) == "" {
		r.Category = "网球拍"
	}
	_, err := q.ExecContext(ctx, `
		INSERT INTO rackets (id, buy_date, brand, model, cost, shop, strings, notes,
		                     created_at, family_id, user_id, category)
		VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8,$9::timestamptz,$10,$11,$12)
		ON CONFLICT (id) DO UPDATE SET
			category=EXCLUDED.category, buy_date=EXCLUDED.buy_date, brand=EXCLUDED.brand, model=EXCLUDED.model,
			cost=EXCLUDED.cost, shop=EXCLUDED.shop, strings=EXCLUDED.strings,
			notes=EXCLUDED.notes, family_id=EXCLUDED.family_id, user_id=EXCLUDED.user_id,
			updated_at=now()`,
		r.ID, dateOrToday(r.BuyDate), r.Brand, r.Model, r.Cost, r.Shop, r.Strings, r.Notes,
		tsOrNow(r.CreatedAt), r.FamilyID, r.UserID, r.Category)
	return err
}

/* ---------------- 可见范围 ---------------- */

// scope 决定一次请求能看到哪些记录：
//
//	member → 只能看自己（明细），家庭合计另算
//	super  → 可看全部家庭，或指定某一个家庭
type scope struct {
	me     *User
	family string // "" 表示全部家庭（仅 super 有效）
}

func newScope(u *User, reqFamily string) scope {
	if u == nil {
		return scope{}
	}
	if u.Role != "super" {
		return scope{me: u, family: u.FamilyID}
	}
	return scope{me: u, family: reqFamily}
}

// detailFilter 判断某条记录是否属于「当前可见明细」。
func (sc scope) detailVisible(familyID, userID string) bool {
	if sc.me == nil {
		return false
	}
	if sc.me.Role != "super" {
		return userID == sc.me.ID
	}
	if sc.family == "" {
		return true
	}
	return familyID == sc.family
}

func (sc scope) familyMatches(familyID string) bool {
	if sc.family == "" {
		return true
	}
	return familyID == sc.family
}

/* ---------------- 报班学时（按教练） ---------------- */

// 旧备份没有明细，保留其原累计金额。新数据由明细按分累加。
func (c *CoachHour) prepareRecharges() (interface{}, error) {
	if c.Recharges == nil {
		if c.TotalCost < 0 {
			return nil, fmt.Errorf("累计充值金额不能为负数")
		}
		return nil, nil
	}
	var total, hundredths int64
	withHours := 0
	for i, r := range c.Recharges {
		if r.At != "" {
			layout := "2006-01-02"
			if len(r.At) > len(layout) {
				layout = "2006-01-02T15:04"
			}
			date, err := time.Parse(layout, r.At)
			if err != nil || date.Year() == 0 {
				return nil, fmt.Errorf("充值日期格式不正确")
			}
			c.Recharges[i].At = date.Format("2006-01-02")
		}
		cents := math.Round(r.Amount * 100)
		gift := math.Round(r.GiftHours * 100)
		if r.GiftHours < 0 || gift > 9999999999 || math.Abs(r.GiftHours*100-gift) > 0.00001 {
			return nil, fmt.Errorf("赠送学时不能为负数，最多保留两位小数")
		}
		if r.Hours == nil && gift > 0 {
			return nil, fmt.Errorf("请填写购买学时，纯赠送请填 0")
		}
		if r.Hours != nil {
			h := math.Round(*r.Hours * 100)
			if h < 0 || h > 9999999999 || math.Abs(*r.Hours*100-h) > 0.00001 {
				return nil, fmt.Errorf("购买学时不能为负数，最多保留两位小数")
			}
			hundredths += int64(h) + int64(gift)
			withHours++
		}
		if cents < 0 || cents > 999999999999 || math.Abs(r.Amount*100-cents) > 0.0001 {
			return nil, fmt.Errorf("充值金额不能为负数，最多保留两位小数")
		}
		if cents == 0 && gift == 0 && (r.Hours == nil || *r.Hours == 0) {
			return nil, fmt.Errorf("请填写充值金额、购买学时或赠送学时")
		}
		total += int64(cents)
	}
	if total > 999999999999 {
		return nil, fmt.Errorf("累计充值金额超出范围")
	}
	if withHours > 0 && withHours != len(c.Recharges) {
		return nil, fmt.Errorf("请补全每笔购买学时")
	}
	if hundredths > 9999999999 {
		return nil, fmt.Errorf("总学时超出范围")
	}
	// 老备份只有账户总学时，不为多笔充值推算分配比例。
	if withHours > 0 {
		c.TotalHours = float64(hundredths) / 100
	}
	c.TotalCost = float64(total) / 100
	data, err := json.Marshal(c.Recharges)
	return string(data), err
}

// 新建或导入账户时避免覆盖已有充值历史。
var errCoachExists = fmt.Errorf("该教练已有账户，请在原账户中添加充值")

func insertCoachHour(ctx context.Context, q execer, c CoachHour) error {
	if c.ID == "" {
		c.ID = "ch-" + newToken()[:12]
	}
	data, err := c.prepareRecharges()
	if err != nil {
		return err
	}
	result, err := q.ExecContext(ctx, `
		INSERT INTO coach_hours (id, user_id, family_id, coach, total_hours, total_cost, note, created_at, recharges)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz,$9::jsonb)
		ON CONFLICT (user_id, coach) DO NOTHING`,
		c.ID, c.UserID, c.FamilyID, strings.TrimSpace(c.Coach), c.TotalHours, c.TotalCost, c.Note, tsOrNow(c.CreatedAt), data)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n == 0 {
		return errCoachExists
	}
	return err
}

// consumptionKey 把「用户 + 教练」拼成统计键，教练名统一去空格。
func consumptionKey(userID, coach string) string {
	return userID + "\x00" + strings.TrimSpace(coach)
}

func accountKey(family, id string) string {
	return "\x00" + family + "\x00" + id
}

func lessonHoursKey(l Lesson) string {
	if !l.CountHours || l.UserID == "" || l.Kind == "体验课" || l.Kind == "自主练习" {
		return ""
	}
	if l.HoursAccountID != "" {
		return accountKey(l.FamilyID, l.HoursAccountID)
	}
	return consumptionKey(l.UserID, l.Coach)
}

// accountOf 由一条教练账户和累计消耗算出完整学时账户。
func accountOf(c CoachHour, name string, usedMin, count int) CoachHourAccount {
	used := float64(usedMin) / 60.0 // 分钟 → 小时
	left := c.TotalHours - used
	if left < 0 {
		left = 0 // 剩余不为负；超额在界面另行提示
	}
	return CoachHourAccount{
		CoachHour: c, DisplayName: name, UsedHours: used,
		RemainingHours: left, LessonCount: count,
	}
}

// readHoursSummary 读取当前可见范围内的教练学时账户，结合课程按「用户+教练」累计消耗。
// 普通成员可以查看同家庭成员的学时，不返回其充值明细和备注。
func readHoursSummary(ctx context.Context, db *sql.DB, sc scope, usedByKey, cntByKey map[string]int) (HoursSummary, error) {
	hs := HoursSummary{Mine: []CoachHourAccount{}, Family: []CoachHourAccount{}}
	if sc.me == nil {
		return hs, nil
	}

	q := `SELECT c.id, c.user_id, c.family_id, c.coach, c.total_hours, c.total_cost, c.note, c.recharges, c.updated_at::text,
	             to_char(c.created_at,'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
	             COALESCE(NULLIF(u.display_name,''),u.username,''), COALESCE(f.name,'')
	      FROM coach_hours c
	      LEFT JOIN users u ON u.id=c.user_id
	      LEFT JOIN families f ON f.id=c.family_id`
	args := []interface{}{}
	if sc.me.Role != "super" {
		q += ` WHERE c.user_id=$1 OR ($2<>'' AND c.family_id=$2 AND (u.family_id=$2 OR u.role='super'))`
		args = append(args, sc.me.ID, sc.me.FamilyID)
	} else if sc.family != "" {
		q += ` WHERE c.family_id=$1`
		args = append(args, sc.family)
	}
	q += ` ORDER BY c.coach`
	rows, err := db.QueryContext(ctx, q, args...)
	if err != nil {
		return hs, err
	}
	defer rows.Close()
	for rows.Next() {
		var c CoachHour
		var name, famName string
		var payments []byte
		if err := rows.Scan(&c.ID, &c.UserID, &c.FamilyID, &c.Coach, &c.TotalHours, &c.TotalCost, &c.Note, &payments, &c.Revision,
			&c.CreatedAt, &name, &famName); err != nil {
			return hs, err
		}
		if len(payments) > 0 {
			if err := json.Unmarshal(payments, &c.Recharges); err != nil {
				return hs, err
			}
		} else if c.TotalCost > 0 {
			c.Recharges = []Recharge{{Amount: c.TotalCost}}
		} else {
			c.Recharges = []Recharge{}
		}
		if name == "" {
			name = famName
		}
		key := consumptionKey(c.UserID, c.Coach)
		explicit := accountKey(c.FamilyID, c.ID)
		if sc.me.Role != "super" && c.UserID != sc.me.ID {
			c = CoachHour{ID: c.ID, UserID: c.UserID, FamilyID: c.FamilyID, Coach: c.Coach, TotalHours: c.TotalHours}
		}
		acc := accountOf(c, name, usedByKey[key]+usedByKey[explicit], cntByKey[key]+cntByKey[explicit])
		hs.Family = append(hs.Family, acc)
		if c.UserID == sc.me.ID {
			hs.Mine = append(hs.Mine, acc)
		}
	}
	return hs, rows.Err()
}

// readHoursCost 返回当前统计范围内所有账户的充值合计。
// 普通成员看不到其他人的账户明细，但家庭总花费仍需包含家庭成员的充值。
func readHoursCost(ctx context.Context, db *sql.DB, sc scope) (float64, error) {
	q := `SELECT COALESCE(SUM(total_cost), 0)::float8 FROM coach_hours`
	args := []interface{}{}
	if sc.me == nil {
		return 0, nil
	}
	if sc.me.Role != "super" {
		q += ` WHERE family_id=$1`
		args = append(args, sc.me.FamilyID)
	} else if sc.family != "" {
		q += ` WHERE family_id=$1`
		args = append(args, sc.family)
	}
	var cost float64
	if err := db.QueryRowContext(ctx, q, args...).Scan(&cost); err != nil {
		return 0, err
	}
	return cost, nil
}

/* ---------------- 整包读取 ---------------- */

// readStateFor 按范围读取数据，并同时算出「我的」与「家庭」两套汇总。
func readStateFor(ctx context.Context, db *sql.DB, sc scope) (State, error) {
	st := State{Version: 1, Me: sc.me}
	st.ensureSlices()
	if sc.me == nil {
		return st, nil
	}

	// 动作库（技术大类）是全系统共用的字典，不做家庭隔离
	rows, err := db.QueryContext(ctx, `SELECT id,name,category,target_level,note,sort_order FROM skills ORDER BY sort_order,name`)
	if err != nil {
		return st, err
	}
	for rows.Next() {
		var s Skill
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
	if sc.me.Role == "super" {
		frows, err := db.QueryContext(ctx, `
			SELECT f.id, f.name, (SELECT count(*) FROM users x WHERE x.family_id=f.id)
			FROM families f ORDER BY f.created_at`)
		if err != nil {
			return st, err
		}
		for frows.Next() {
			var f Family
			if err := frows.Scan(&f.ID, &f.Name, &f.Members); err != nil {
				frows.Close()
				return st, err
			}
			st.Families = append(st.Families, f)
		}
		frows.Close()
	}

	famTotals := Totals{}
	mine := Totals{}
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
		var l Lesson
		if err := rows.Scan(&l.ID, &l.Date, &l.Time, &l.Kind, &l.Coach, &l.Duration, &l.Cost,
			&l.BookingID, &l.Mood, &l.Notes, &l.NextFocus, &l.CreatedAt,
			&l.FamilyID, &l.UserID, &l.CountHours, &l.HoursAccountID); err != nil {
			rows.Close()
			return st, err
		}
		l.Skills = []LessonSkill{}
		// 体验课强制不计学时；其余按用户勾选决定是否消耗对应教练的学时
		if key := lessonHoursKey(l); key != "" {
			usedByKey[key] += l.Duration
			cntByKey[key]++
		}
		if sc.familyMatches(l.FamilyID) {
			famTotals.Lessons++
			famTotals.Minutes += l.Duration
			famTotals.LessonCost += l.Cost
		}
		if l.UserID == sc.me.ID {
			mine.Lessons++
			mine.Minutes += l.Duration
			mine.LessonCost += l.Cost
		}
		if sc.detailVisible(l.FamilyID, l.UserID) {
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
		var s LessonSkill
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
		var b Booking
		if err := rows.Scan(&b.ID, &b.Date, &b.Name, &b.Type, &b.Surface, &b.City, &b.Address,
			&b.MapURL, &b.TimeSlot, &b.Duration, &b.Cost, &b.Status, &b.Partners, &b.Notes,
			&b.CreatedAt, &b.FamilyID, &b.UserID, &b.SyncedFrom, &b.PartnerUserID); err != nil {
			rows.Close()
			return st, err
		}
		// 同步副本只计入家人自己的明细与个人统计；家庭合计由原始场地记录统计一次
		if b.Status != "cancelled" && b.SyncedFrom == "" && sc.familyMatches(b.FamilyID) {
			famTotals.Bookings++
			famTotals.BookingCost += b.Cost
		}
		if b.Status != "cancelled" && b.UserID == sc.me.ID {
			mine.Bookings++
			mine.BookingCost += b.Cost
		}
		if sc.detailVisible(b.FamilyID, b.UserID) {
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
		var r Racket
		if err := rows.Scan(&r.ID, &r.BuyDate, &r.Brand, &r.Model, &r.Cost, &r.Shop,
			&r.Strings, &r.Notes, &r.CreatedAt, &r.FamilyID, &r.UserID, &r.Category); err != nil {
			rows.Close()
			return st, err
		}
		if sc.familyMatches(r.FamilyID) {
			famTotals.Rackets++
			famTotals.RacketCost += r.Cost
		}
		if r.UserID == sc.me.ID {
			mine.Rackets++
			mine.RacketCost += r.Cost
		}
		if sc.detailVisible(r.FamilyID, r.UserID) {
			st.Rackets = append(st.Rackets, r)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return st, err
	}

	hours, err := readHoursSummary(ctx, db, sc, usedByKey, cntByKey)
	if err != nil {
		return st, err
	}
	st.Hours = hours
	// 总花费按实际充值口径统计。旧课程费用字段保留用于兼容历史数据，
	// 但不再进入总和，避免充值后再次重复计算课程费用。
	famTotals.HoursCost, err = readHoursCost(ctx, db, sc)
	if err != nil {
		return st, err
	}
	for _, acc := range hours.Family {
		if acc.UserID == sc.me.ID {
			mine.HoursCost += acc.TotalCost
		}
	}
	famTotals.Spend = famTotals.BookingCost + famTotals.HoursCost + famTotals.RacketCost
	mine.Spend = mine.BookingCost + mine.HoursCost + mine.RacketCost

	sum := Summary{
		FamilyID:   sc.family,
		FamilyName: sc.me.FamilyName,
		Mine:       mine,
		Family:     famTotals,
	}
	if sc.me.Role != "super" {
		sum.Scope = "own"
		sum.ScopeLabel = "我 + 家庭合计"
	} else if sc.family == "" {
		sum.Scope = "all"
		sum.ScopeLabel = "全部家庭"
		sum.FamilyName = "全部家庭"
	} else {
		sum.Scope = "family"
		for _, f := range st.Families {
			if f.ID == sc.family {
				sum.ScopeLabel = f.Name
				sum.FamilyName = f.Name
				sum.Members = f.Members
				break
			}
		}
	}
	st.Summary = sum
	// 导出备份需要原始学时账户记录（可见范围内）
	for _, acc := range hours.Family {
		if sc.detailVisible(acc.FamilyID, acc.UserID) {
			st.CoachHours = append(st.CoachHours, acc.CoachHour)
		}
	}
	return st, nil
}

/* ---------------- 整包写入（导入 / 清空，限定在当前范围内） ---------------- */

func applyStateFor(ctx context.Context, db *sql.DB, st State, sc scope) error {
	if sc.me == nil {
		return fmt.Errorf("未登录")
	}
	// 超级管理员不属于任何家庭：录入/导入前必须先选中一个家庭，
	// 否则写入的记录会没有家庭归属（清空操作不受此限制）。
	if sc.me.Role == "super" && sc.family == "" &&
		(len(st.Lessons) > 0 || len(st.Bookings) > 0 || len(st.Rackets) > 0 || len(st.CoachHours) > 0) {
		return fmt.Errorf("请先在上方选择一个家庭，再导入数据")
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	// 只清空当前用户可见范围内的数据，不会影响其他家庭
	sameFamily := sc.me.FamilyID
	if sc.me.Role == "super" && sc.family != "" {
		sameFamily = sc.family
	}
	if sc.me.Role == "super" && sc.family == "" {
		for _, stmt := range []string{
			`DELETE FROM lesson_skills`,
			`DELETE FROM lessons`, `DELETE FROM bookings`, `DELETE FROM rackets`,
			`DELETE FROM coach_hours`,
		} {
			if _, err := tx.ExecContext(ctx, stmt); err != nil {
				return err
			}
		}
	} else if sc.me.Role == "super" {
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
	} else {
		for _, t := range []string{"lessons", "bookings", "rackets", "coach_hours"} {
			if _, err := tx.ExecContext(ctx,
				`DELETE FROM `+t+` WHERE user_id=$1`, sc.me.ID); err != nil {
				return err
			}
		}
		if _, err := tx.ExecContext(ctx,
			`DELETE FROM lesson_skills WHERE lesson_id NOT IN (SELECT id FROM lessons)`); err != nil {
			return err
		}
	}

	for _, s := range st.Skills {
		if err := upsertSkill(ctx, tx, s); err != nil {
			return err
		}
	}
	// 恢复家庭备份时保留各条记录的归属，演示数据默认归导入人。
	restoreOwner := func(uid string) (string, error) {
		if uid == "" || uid == sc.me.ID {
			return sc.me.ID, nil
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
		if err := upsertLesson(ctx, tx, l); err != nil {
			return err
		}
	}
	for _, b := range st.Bookings {
		b.FamilyID = sameFamily
		b.UserID, err = restoreOwner(b.UserID)
		if err != nil {
			return err
		}
		if err := upsertBooking(ctx, tx, b); err != nil {
			return err
		}
	}
	for _, r := range st.Rackets {
		r.FamilyID = sameFamily
		r.UserID, err = restoreOwner(r.UserID)
		if err != nil {
			return err
		}
		if err := upsertRacket(ctx, tx, r); err != nil {
			return err
		}
	}
	for _, c := range st.CoachHours {
		c.FamilyID = sameFamily
		c.UserID, err = restoreOwner(c.UserID)
		if err != nil {
			return err
		}
		if err := insertCoachHour(ctx, tx, c); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// defaultSkillSeeds 是首次启动时写入数据库的技术大类。
// 只在 skills 表为空时写入，之后完全由用户在页面上维护。
var defaultSkillSeeds = [][2]string{
	{"技术大类", "握拍与准备"},
	{"技术大类", "正手"},
	{"技术大类", "反手"},
	{"技术大类", "发球"},
	{"技术大类", "接发球"},
	{"技术大类", "网前"},
	{"技术大类", "步伐与移动"},
	{"技术大类", "战术"},
}

func seedSkills(ctx context.Context, db *sql.DB) error {
	var n int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM skills`).Scan(&n); err != nil {
		return err
	}
	if n > 0 {
		return nil
	}
	for i, s := range defaultSkillSeeds {
		if err := upsertSkill(ctx, db, Skill{
			ID:       fmt.Sprintf("sk%d", i+1),
			Name:     s[1],
			Category: s[0],
			Target:   5,
			Order:    i,
		}); err != nil {
			return err
		}
	}
	return nil
}

func tableCounts(ctx context.Context, db *sql.DB) (map[string]int, error) {
	counts := map[string]int{}
	for _, t := range []string{"lessons", "bookings", "rackets", "coach_hours", "skills", "users", "families"} {
		var n int
		if err := db.QueryRowContext(ctx, `SELECT count(*) FROM `+t).Scan(&n); err != nil {
			return nil, err
		}
		counts[t] = n
	}
	return counts, nil
}
