package access

import (
	"context"
	"database/sql"
	"fmt"
)

var ErrOwnerMismatch = fmt.Errorf("记录归属不匹配")

type rowQuerier interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

// RecordOwner 允许在普通连接或业务事务中查询记录归属。
func RecordOwner(ctx context.Context, db rowQuerier, table, id string) (familyID, userID string, found bool, err error) {
	okTable := map[string]bool{"lessons": true, "bookings": true, "rackets": true}[table]
	if !okTable {
		return "", "", false, fmt.Errorf("未知的资源类型")
	}
	err = db.QueryRowContext(ctx,
		`SELECT family_id, user_id FROM `+table+` WHERE id=$1`, id).Scan(&familyID, &userID)
	if err == sql.ErrNoRows {
		return "", "", false, nil
	}
	if err != nil {
		return "", "", false, err
	}
	return familyID, userID, true, nil
}

// CanModify 普通用户只能改自己的记录；管理员可以改当前范围内的记录。
func CanModify(sc Scope, familyID, userID string) bool {
	return sc.DetailVisible(familyID, userID)
}

// TagOwner 给新记录打上家庭与用户标记。
// 超级管理员不属于任何家庭，记录归属到他当前选中的家庭（未选家庭时由调用方拦截）。
func TagOwner(sc Scope, familyID, userID *string) {
	if sc.Me == nil {
		return
	}
	if *familyID == "" {
		if sc.Me.Role == "super" {
			*familyID = sc.Family
		} else {
			*familyID = sc.Me.FamilyID
		}
	}
	if *userID == "" {
		*userID = sc.Me.ID
	}
}

// SuperNeedsFamily 超级管理员录入业务数据前必须先选一个家庭，
// 否则记录会没有家庭归属，谁都统计不到。
func SuperNeedsFamily(sc Scope) bool {
	return sc.Me != nil && sc.Me.Role == "super" && sc.Family == ""
}
