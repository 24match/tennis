package model

type Skill struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Category string `json:"category"`
	Target   int    `json:"target"`
	Note     string `json:"note"`
	Order    int    `json:"order"`
}
