package model

import (
	"fmt"
	"time"
)

func NewID() string {
	return fmt.Sprintf("r%x", time.Now().UnixNano())
}
