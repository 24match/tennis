package access

import (
	"tennis-journal/internal/model"
)

// Scope 决定一次请求能看到哪些记录：
//
//	member → 只能看自己（明细），家庭合计另算
//	super  → 可看全部家庭，或指定某一个家庭
type Scope struct {
	Me     *model.User
	Family string // "" 表示全部家庭（仅 super 有效）
}

func NewScope(u *model.User, reqFamily string) Scope {
	if u == nil {
		return Scope{}
	}
	if u.Role != "super" {
		return Scope{Me: u, Family: u.FamilyID}
	}
	return Scope{Me: u, Family: reqFamily}
}

// DetailVisible 判断某条记录是否属于「当前可见明细」。
func (sc Scope) DetailVisible(familyID, userID string) bool {
	if sc.Me == nil {
		return false
	}
	if sc.Me.Role != "super" {
		return userID == sc.Me.ID
	}
	return sc.FamilyMatches(familyID)
}

func (sc Scope) FamilyMatches(familyID string) bool {
	return sc.Me != nil && (sc.Family == "" || familyID == sc.Family)
}
