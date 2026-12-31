package model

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
