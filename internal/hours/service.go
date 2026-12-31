package hours

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"strings"

	"tennis-journal/internal/access"
	"tennis-journal/internal/model"
)

func save(ctx context.Context, db *sql.DB, sc access.Scope, in *model.CoachHour) (string, int, error) {
	in.Coach = strings.TrimSpace(in.Coach)
	if in.Coach == "" {
		return "", http.StatusBadRequest, fmt.Errorf("请填写教练姓名")
	}
	if in.TotalHours < 0 {
		return "", http.StatusBadRequest, fmt.Errorf("总学时不能为负数")
	}
	data, err := prepareRecharges(in)
	if err != nil {
		return "", http.StatusBadRequest, err
	}
	if in.ID == "" {
		for _, r := range in.Recharges {
			if r.At == "" {
				return "", http.StatusBadRequest, fmt.Errorf("请填写充值日期")
			}
		}
	}

	// 确定账户归属用户
	target := sc.Me.ID // 默认自己
	if in.UserID != "" && in.UserID != sc.Me.ID {
		if sc.Me.Role != "super" {
			return "", http.StatusForbidden, fmt.Errorf("只能修改自己的学时")
		}
		var fam sql.NullString
		err := db.QueryRowContext(ctx, `SELECT family_id FROM users WHERE id=$1`, in.UserID).Scan(&fam)
		if err == sql.ErrNoRows {
			return "", http.StatusNotFound, fmt.Errorf("用户不存在")
		}
		if err != nil {
			return "", http.StatusInternalServerError, err
		}
		if !sc.FamilyMatches(fam.String) {
			return "", http.StatusForbidden, fmt.Errorf("该成员不在当前查看的家庭范围内")
		}
		target = in.UserID
	}

	// 归属家庭：成员用自己家庭的 id；超管代建时用目标用户的家庭
	var familyID string
	var fam sql.NullString
	if err := db.QueryRowContext(ctx, `SELECT family_id FROM users WHERE id=$1`, target).Scan(&fam); err != nil {
		return "", http.StatusInternalServerError, err
	}
	familyID = fam.String
	if target == sc.Me.ID && sc.Me.Role == "super" && in.ID == "" {
		if sc.Family == "" {
			return "", http.StatusBadRequest, fmt.Errorf("请先选择家庭")
		}
		familyID = sc.Family
	}

	// 编辑已有账户：按 id 更新，而不是靠 (user_id, coach) 冲突。
	// 否则改名后 (user,新教练) 不冲突会走 INSERT，带着旧 id 触发主键冲突。
	if in.ID != "" {
		var recUser, recFam, oldCoach string
		err := db.QueryRowContext(ctx,
			`SELECT user_id, family_id, coach FROM coach_hours WHERE id=$1`, in.ID).
			Scan(&recUser, &recFam, &oldCoach)
		if err == sql.ErrNoRows {
			return "", http.StatusNotFound, fmt.Errorf("学时账户不存在")
		}
		if err != nil {
			return "", http.StatusInternalServerError, err
		}
		if !access.CanModify(sc, recFam, recUser) {
			return "", http.StatusForbidden, fmt.Errorf("只能修改自己或当前范围内的学时账户")
		}
		// 归属以库里记录为准，防止越权把账户改到别人名下
		target = recUser
		familyID = recFam

		renamed := strings.TrimSpace(oldCoach) != in.Coach
		if renamed {
			// 新教练名若已在该用户下存在另一账户，给出明确提示而不是数据库报错
			var dup int
			if err := db.QueryRowContext(ctx,
				`SELECT count(*) FROM coach_hours WHERE user_id=$1 AND coach=$2 AND id<>$3`,
				target, in.Coach, in.ID).Scan(&dup); err != nil {
				return "", http.StatusInternalServerError, err
			}
			if dup > 0 {
				var disp string
				_ = db.QueryRowContext(ctx, `SELECT COALESCE(display_name,username,'') FROM users WHERE id=$1`, target).Scan(&disp)
				return "", http.StatusConflict, fmt.Errorf("%s 名下已经有教练「%s」的学时账户了，请换个名字或直接编辑那条记录", disp, in.Coach)
			}
		}

		tx, err := db.BeginTx(ctx, nil)
		if err != nil {
			return "", http.StatusInternalServerError, err
		}
		defer tx.Rollback()
		result, err := tx.ExecContext(ctx,
			`UPDATE coach_hours SET coach=$1, total_hours=$2, total_cost=$3, note=$4, recharges=$6::jsonb, updated_at=now()
                     WHERE id=$5 AND (updated_at::text=$7 OR ($7='' AND recharges IS NULL))`,
			in.Coach, in.TotalHours, in.TotalCost, in.Note, in.ID, data, in.Revision)
		if err != nil {
			return "", http.StatusInternalServerError, err
		}
		if n, err := result.RowsAffected(); err != nil || n == 0 {
			return "", http.StatusConflict, fmt.Errorf("账户已发生变化，请刷新后重新编辑")
		}
		// 改教练名时同步更新该用户课程里的教练名，保证已消耗学时不丢失
		if renamed {
			if _, err := tx.ExecContext(ctx,
				`UPDATE lessons SET coach=$1 WHERE (hours_account_id=$4 AND family_id=$5)
						 OR (hours_account_id='' AND user_id=$2 AND btrim(coach)=$3)`,
				in.Coach, target, strings.TrimSpace(oldCoach), in.ID, familyID); err != nil {
				return "", http.StatusInternalServerError, err
			}
		}
		if err := tx.Commit(); err != nil {
			return "", http.StatusInternalServerError, err
		}
		return target, http.StatusOK, nil
	}

	// 新增账户
	c := model.CoachHour{
		UserID: target, FamilyID: familyID,
		Coach: in.Coach, TotalHours: in.TotalHours, TotalCost: in.TotalCost, Recharges: in.Recharges, Note: in.Note,
	}
	if err := Insert(ctx, db, c); err != nil {
		if err == errCoachExists {
			return "", http.StatusConflict, err
		}
		return "", http.StatusInternalServerError, err
	}

	return target, http.StatusOK, nil
}

func remove(ctx context.Context, db *sql.DB, sc access.Scope, id string) (int, error) {
	var fam, uid string
	err := db.QueryRowContext(ctx, `SELECT family_id, user_id FROM coach_hours WHERE id=$1`, id).Scan(&fam, &uid)
	if err == sql.ErrNoRows {
		return http.StatusNotFound, fmt.Errorf("学时账户不存在")
	}
	if err != nil {
		return http.StatusInternalServerError, err
	}
	if !access.CanModify(sc, fam, uid) {
		return http.StatusForbidden, fmt.Errorf("只能删除自己或当前范围内的学时账户")
	}
	if _, err := db.ExecContext(ctx, `DELETE FROM coach_hours WHERE id=$1`, id); err != nil {
		return http.StatusInternalServerError, err
	}
	return http.StatusOK, nil
}
