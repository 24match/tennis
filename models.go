package main

// JSON 字段名与前端 web/app.js 中的 state 结构一一对应。

// User 是登录身份；FamilyID + FamilyName 决定其可见范围。
type User struct {
	ID          string `json:"id"`
	Username    string `json:"username"`
	DisplayName string `json:"displayName"`
	Role        string `json:"role"` // super | member
	FamilyID    string `json:"familyId"`
	FamilyName  string `json:"familyName"`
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
	LessonCost  float64 `json:"lessonCost"`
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
	Level   int     `json:"level"`
	Note    string `json:"note"`
}

type Lesson struct {
	ID        string        `json:"id"`
	Date      string        `json:"date"`
	Time      string        `json:"time"`
	Kind      string        `json:"kind"`
	Coach     string        `json:"coach"`
	Duration  int           `json:"duration"`
	Cost      float64       `json:"cost"`
	BookingID string        `json:"bookingId"`
	Mood      int           `json:"mood"`
	Notes     string        `json:"notes"`
	NextFocus string        `json:"nextFocus"`
	Skills    []LessonSkill `json:"skills"`
	CreatedAt string        `json:"createdAt"`
	FamilyID  string        `json:"familyId,omitempty"`
	UserID    string        `json:"userId,omitempty"`
	Owner     string        `json:"owner,omitempty"`
}

type Booking struct {
	ID        string  `json:"id"`
	Date      string  `json:"date"`
	Name      string  `json:"name"`
	Type      string  `json:"type"`
	Surface   string  `json:"surface"`
	City      string  `json:"city"`
	Address   string  `json:"address"`
	MapURL    string  `json:"mapUrl"`
	TimeSlot  string  `json:"timeSlot"`
	Duration  int     `json:"duration"`
	Cost      float64 `json:"cost"`
	Status    string  `json:"status"`
	Partners  string  `json:"partners"`
	Notes     string  `json:"notes"`
	CreatedAt string  `json:"createdAt"`
	FamilyID  string  `json:"familyId,omitempty"`
	UserID    string  `json:"userId,omitempty"`
	Owner     string  `json:"owner,omitempty"`
}

type Racket struct {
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
	Version  int       `json:"version"`
	Demo     bool      `json:"demo"`
	Me       *User     `json:"me"`
	Families []Family  `json:"families"`
	Summary  Summary   `json:"summary"`
	Skills   []Skill   `json:"skills"`
	Lessons  []Lesson  `json:"lessons"`
	Bookings []Booking `json:"bookings"`
	Rackets  []Racket  `json:"rackets"`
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
	for i := range s.Lessons {
		if s.Lessons[i].Skills == nil {
			s.Lessons[i].Skills = []LessonSkill{}
		}
	}
}
