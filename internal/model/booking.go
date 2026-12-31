package model

type Booking struct {
	ID            string  `json:"id"`
	Date          string  `json:"date"`
	Name          string  `json:"name"`
	Type          string  `json:"type"`
	Surface       string  `json:"surface"`
	City          string  `json:"city"`
	Address       string  `json:"address"`
	MapURL        string  `json:"mapUrl"`
	TimeSlot      string  `json:"timeSlot"`
	Duration      int     `json:"duration"`
	Cost          float64 `json:"cost"`
	Status        string  `json:"status"`
	Partners      string  `json:"partners"`
	Notes         string  `json:"notes"`
	CreatedAt     string  `json:"createdAt"`
	FamilyID      string  `json:"familyId,omitempty"`
	UserID        string  `json:"userId,omitempty"`
	Owner         string  `json:"owner,omitempty"`
	SyncedFrom    string  `json:"syncedFrom,omitempty"`    // 由同行家人同步过来的副本，指向原始场地 id
	PartnerUserID string  `json:"partnerUserId,omitempty"` // 原始记录下拉选中的同家庭同行成员 id
}
