package model

// User 是登录身份；FamilyID + FamilyName 决定其可见范围。
type User struct {
	ID          string  `json:"id"`
	Username    string  `json:"username"`
	DisplayName string  `json:"displayName"`
	Role        string  `json:"role"` // super | member
	FamilyID    string  `json:"familyId"`
	FamilyName  string  `json:"familyName"`
	TotalHours  float64 `json:"totalHours"` // 报班购买的总学时（小时）
}
