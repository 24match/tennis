package hours

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"

	"tennis-journal/internal/access"
	"tennis-journal/internal/auth"
	"tennis-journal/internal/database"
	"tennis-journal/internal/model"
)

// 新建或导入账户时避免覆盖已有充值历史。
var errCoachExists = fmt.Errorf("该教练已有账户，请在原账户中添加充值")

func Insert(ctx context.Context, q database.Execer, c model.CoachHour) error {
	if c.ID == "" {
		c.ID = "ch-" + auth.NewToken()[:12]
	}
	data, err := prepareRecharges(&c)
	if err != nil {
		return err
	}
	result, err := q.ExecContext(ctx, `
		INSERT INTO coach_hours (id, user_id, family_id, coach, total_hours, total_cost, note, created_at, recharges)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz,$9::jsonb)
		ON CONFLICT (user_id, coach) DO NOTHING`,
		c.ID, c.UserID, c.FamilyID, strings.TrimSpace(c.Coach), c.TotalHours, c.TotalCost, c.Note, database.TsOrNow(c.CreatedAt), data)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n == 0 {
		return errCoachExists
	}
	return err
}

// ReadSummary 读取当前可见范围内的教练学时账户，结合课程按「用户+教练」累计消耗。
// 普通成员可以查看同家庭成员的学时，不返回其充值明细和备注。
func ReadSummary(ctx context.Context, db *sql.DB, sc access.Scope, usedByKey, cntByKey map[string]int) (model.HoursSummary, error) {
	hs := model.HoursSummary{Mine: []model.CoachHourAccount{}, Family: []model.CoachHourAccount{}}
	if sc.Me == nil {
		return hs, nil
	}

	q := `SELECT c.id, c.user_id, c.family_id, c.coach, c.total_hours, c.total_cost, c.note, c.recharges, c.updated_at::text,
	             to_char(c.created_at,'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
	             COALESCE(NULLIF(u.display_name,''),u.username,''), COALESCE(f.name,'')
	      FROM coach_hours c
	      LEFT JOIN users u ON u.id=c.user_id
	      LEFT JOIN families f ON f.id=c.family_id`
	args := []interface{}{}
	if sc.Me.Role != "super" {
		q += ` WHERE c.user_id=$1 OR ($2<>'' AND c.family_id=$2 AND (u.family_id=$2 OR u.role='super'))`
		args = append(args, sc.Me.ID, sc.Me.FamilyID)
	} else if sc.Family != "" {
		q += ` WHERE c.family_id=$1`
		args = append(args, sc.Family)
	}
	q += ` ORDER BY c.coach`
	rows, err := db.QueryContext(ctx, q, args...)
	if err != nil {
		return hs, err
	}
	defer rows.Close()
	for rows.Next() {
		var c model.CoachHour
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
			c.Recharges = []model.Recharge{{Amount: c.TotalCost}}
		} else {
			c.Recharges = []model.Recharge{}
		}
		if name == "" {
			name = famName
		}
		key := consumptionKey(c.UserID, c.Coach)
		explicit := accountKey(c.FamilyID, c.ID)
		if sc.Me.Role != "super" && c.UserID != sc.Me.ID {
			c = model.CoachHour{ID: c.ID, UserID: c.UserID, FamilyID: c.FamilyID, Coach: c.Coach, TotalHours: c.TotalHours}
		}
		acc := accountOf(c, name, usedByKey[key]+usedByKey[explicit], cntByKey[key]+cntByKey[explicit])
		hs.Family = append(hs.Family, acc)
		if c.UserID == sc.Me.ID {
			hs.Mine = append(hs.Mine, acc)
		}
	}
	return hs, rows.Err()
}

// ReadCost 返回当前统计范围内所有账户的充值合计。
// 普通成员看不到其他人的账户明细，但家庭总花费仍需包含家庭成员的充值。
func ReadCost(ctx context.Context, db *sql.DB, sc access.Scope) (float64, error) {
	q := `SELECT COALESCE(SUM(total_cost), 0)::float8 FROM coach_hours`
	args := []interface{}{}
	if sc.Me == nil {
		return 0, nil
	}
	if sc.Me.Role != "super" {
		q += ` WHERE family_id=$1`
		args = append(args, sc.Me.FamilyID)
	} else if sc.Family != "" {
		q += ` WHERE family_id=$1`
		args = append(args, sc.Family)
	}
	var cost float64
	if err := db.QueryRowContext(ctx, q, args...).Scan(&cost); err != nil {
		return 0, err
	}
	return cost, nil
}

// 只聚合当前页账户的课程消耗，同时兼容历史课程按用户和教练名匹配。
func FillUsage(ctx context.Context, db *sql.DB, accounts []model.CoachHourAccount) error {
	args := []any{}
	marks := []string{}
	for i, a := range accounts {
		args = append(args, a.ID)
		marks = append(marks, fmt.Sprintf("$%d", i+1))
	}
	rows, err := db.QueryContext(ctx, `SELECT c.id,sum(x.duration_min),count(*) FROM coach_hours c JOIN lessons x ON
 ((x.hours_account_id=c.id AND x.family_id=c.family_id) OR (x.hours_account_id='' AND x.user_id=c.user_id AND trim(x.coach)=trim(c.coach)))
 WHERE x.count_hours AND x.user_id<>'' AND x.kind NOT IN ('体验课','自主练习') AND c.id IN (`+strings.Join(marks, ",")+`) GROUP BY c.id`, args...)
	if err != nil {
		return err
	}
	defer rows.Close()
	for i, a := range accounts {
		accounts[i] = accountOf(a.CoachHour, a.DisplayName, 0, 0)
	}
	for rows.Next() {
		var id string
		var minutes, count int
		if err := rows.Scan(&id, &minutes, &count); err != nil {
			return err
		}
		for i, a := range accounts {
			if a.ID == id {
				accounts[i] = accountOf(a.CoachHour, a.DisplayName, minutes, count)
			}
		}
	}
	return rows.Err()
}
