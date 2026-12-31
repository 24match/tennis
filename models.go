package main

// JSON 字段名与前端 web/app.js 中的 state 结构一一对应。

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

type Skill struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Category string `json:"category"`
	Target   int    `json:"target"`
	Note     string `json:"note"`
	Order    int    `json:"order"`
}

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

type Booking struct {
	ID         string  `json:"id"`
	Date       string  `json:"date"`
	Name       string  `json:"name"`
	Type       string  `json:"type"`
	Surface    string  `json:"surface"`
	City       string  `json:"city"`
	Address    string  `json:"address"`
	MapURL     string  `json:"mapUrl"`
	TimeSlot   string  `json:"timeSlot"`
	Duration   int     `json:"duration"`
	Cost       float64 `json:"cost"`
	Status     string  `json:"status"`
	Partners   string  `json:"partners"`
	Notes      string  `json:"notes"`
	CreatedAt  string  `json:"createdAt"`
	FamilyID   string  `json:"familyId,omitempty"`
	UserID     string  `json:"userId,omitempty"`
	Owner         string  `json:"owner,omitempty"`
	SyncedFrom    string  `json:"syncedFrom,omitempty"`    // 由同行家人同步过来的副本，指向原始场地 id
	PartnerUserID string  `json:"partnerUserId,omitempty"` // 原始记录下拉选中的同家庭同行成员 id
}

type Racket struct {
	Category  string  `json:"category"`
	ID        string  `json:"id"`
	BuyDate   string  `json:"buyDate"`
	Brand     string  `json:"brand"`
	Model     string  `json:"model"`
	Cost      float64 `json:"cost"`
	Shop      string  `json:"shop"`
	Strings   string  `json:"strings"`
	Notes     string  `json:"notes"`
	CreatedAt string  `json:"createdAt"`
	FamilyID  string  `json:"familyId,omitempty"`
	UserID    string  `json:"userId,omitempty"`
	Owner     string  `json:"owner,omitempty"`
}

type State struct {
	Version    int          `json:"version"`
	Demo       bool         `json:"demo"`
	Me         *User        `json:"me"`
	Families   []Family     `json:"families"`
	Summary    Summary      `json:"summary"`
	Hours      HoursSummary `json:"hours"`
	Skills     []Skill      `json:"skills"`
	Lessons    []Lesson     `json:"lessons"`
	Bookings   []Booking    `json:"bookings"`
	Rackets    []Racket     `json:"rackets"`
	CoachHours []CoachHour  `json:"coachHours"`
}

func (s *State) ensureSlices() {
	if s.Skills == nil {
		s.Skills = []Skill{}
	}
	if s.Lessons == nil {
		s.Lessons = []Lesson{}
	}
	if s.Bookings == nil {
		s.Bookings = []Booking{}
	}
	if s.Rackets == nil {
		s.Rackets = []Racket{}
	}
	if s.Families == nil {
		s.Families = []Family{}
	}
	if s.CoachHours == nil {
		s.CoachHours = []CoachHour{}
	}
	for i := range s.Lessons {
		if s.Lessons[i].Skills == nil {
			s.Lessons[i].Skills = []LessonSkill{}
		}
	}
}
