package model

// Family 是家庭层级：一个家庭下可以有多个用户。
type Family struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Members int    `json:"members,omitempty"`
}

// Totals 是某个人或某个家庭的汇总口径（只给数字，不含明细）。
type Totals struct {
	Lessons     int     `json:"lessons"`
	Bookings    int     `json:"bookings"`
	Rackets     int     `json:"rackets"`
	Minutes     int     `json:"minutes"`
	BookingCost float64 `json:"bookingCost"`
	LessonCost  float64 `json:"lessonCost,omitempty"` // 旧字段，课程费用不再参与新统计
	HoursCost   float64 `json:"hoursCost"`            // 学时账户累计充值金额
	RacketCost  float64 `json:"racketCost"`
	Spend       float64 `json:"spend"`
}

// Summary 描述当前视图的范围：我看得到的明细 vs 家庭的合计。
type Summary struct {
	Scope      string `json:"scope"` // own | family | all
	ScopeLabel string `json:"scopeLabel"`
	FamilyID   string `json:"familyId"`
	FamilyName string `json:"familyName"`
	Members    int    `json:"members"`
	Mine       Totals `json:"mine"`
	Family     Totals `json:"familyTotals"`
}
