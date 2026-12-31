package model

type Recharge struct {
	GiftHours float64  `json:"giftHours,omitempty"` // 赠送学时，不增加充值金额
	At        string   `json:"at"`                  // YYYY-MM-DD，兼容旧版带时分的记录
	Amount    float64  `json:"amount"`
	Hours     *float64 `json:"hours,omitempty"` // 旧记录缺少逐笔学时
}

// CoachHour 是一个用户在某个教练处的学时账户记录（数据库实体）。
// 同一用户下教练唯一；一个用户可有多个教练账户。
type CoachHour struct {
	Recharges  []Recharge `json:"recharges"`
	Revision   string     `json:"revision,omitempty"`
	ID         string     `json:"id"`
	UserID     string     `json:"userId,omitempty"`
	FamilyID   string     `json:"familyId,omitempty"`
	Coach      string     `json:"coach"`
	TotalHours float64    `json:"totalHours"`
	TotalCost  float64    `json:"totalCost"` // 账户累计充值金额（元）
	Note       string     `json:"note"`
	CreatedAt  string     `json:"createdAt"`
}

// CoachHourAccount 是在 CoachHour 上附加了实时计算结果（已用/剩余/课数）的视图。
type CoachHourAccount struct {
	CoachHour
	DisplayName    string  `json:"displayName"`    // 账户所属人（超管查看家庭成员时有用）
	UsedHours      float64 `json:"usedHours"`      // 已消耗学时 = 计入学时课程时长之和
	RemainingHours float64 `json:"remainingHours"` // 剩余 = 总学时 - 已消耗
	LessonCount    int     `json:"lessonCount"`    // 计入学时的课程数
}

// HoursSummary 是当前视图下的学时概况：我的教练账户 + 范围内账户（其他家庭成员仅可查看学时）。
type HoursSummary struct {
	Mine   []CoachHourAccount `json:"mine"`
	Family []CoachHourAccount `json:"family"`
}
