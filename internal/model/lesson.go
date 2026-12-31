package model

type LessonSkill struct {
	SkillID string `json:"skillId"`
	Name    string `json:"name"`
	Level   int    `json:"level"`
	Note    string `json:"note"`
}

type Lesson struct {
	HoursAccountID string        `json:"hoursAccountId,omitempty"`
	ID             string        `json:"id"`
	Date           string        `json:"date"`
	Time           string        `json:"time"`
	Kind           string        `json:"kind"`
	Coach          string        `json:"coach"`
	Duration       int           `json:"duration"`
	Cost           float64       `json:"cost"` // 旧字段，课程费用改由学时账户充值金额统计
	BookingID      string        `json:"bookingId"`
	Mood           int           `json:"mood"`
	Notes          string        `json:"notes"`
	NextFocus      string        `json:"nextFocus"`
	Skills         []LessonSkill `json:"skills"`
	CountHours     bool          `json:"countHours"` // 该堂课是否计入报班学时消耗
	CreatedAt      string        `json:"createdAt"`
	FamilyID       string        `json:"familyId,omitempty"`
	UserID         string        `json:"userId,omitempty"`
	Owner          string        `json:"owner,omitempty"`
}
