package hours

import (
	"testing"

	"tennis-journal/internal/model"
)

func TestRechargeTotal(t *testing.T) {
	c := model.CoachHour{TotalCost: 5000}
	if data, err := prepareRecharges(&c); err != nil || data != nil || c.TotalCost != 5000 {
		t.Fatal("legacy balance changed")
	}
	c.Recharges = []model.Recharge{{At: "2025-12-31T23:59", Amount: 0.10}, {At: "2026-01-01T00:00", Amount: 0.20}}
	if _, err := prepareRecharges(&c); err != nil || c.TotalCost != 0.30 {
		t.Fatalf("unexpected total %v, error %v", c.TotalCost, err)
	}
	c.Recharges = []model.Recharge{}
	if _, err := prepareRecharges(&c); err != nil || c.TotalCost != 0 {
		t.Fatal("removing all payments did not reset the total")
	}
}

func TestInvalidRecharge(t *testing.T) {
	for _, payment := range []model.Recharge{
		{At: "2026-02-29T10:00", Amount: 50},
		{At: "2026-12-01T24:00", Amount: 50},
		{At: "2026-12-01T10:00", Amount: -1},
		{At: "2026-12-01T10:00", Amount: 10.123},
	} {
		c := model.CoachHour{Recharges: []model.Recharge{payment}}
		if _, err := prepareRecharges(&c); err == nil {
			t.Errorf("accepted invalid payment %+v", payment)
		}
	}
}

func TestRechargeHours(t *testing.T) {
	eleven, half := 11.0, 0.5
	c := model.CoachHour{TotalHours: 99, Recharges: []model.Recharge{
		{At: "2026-11-26T09:41", Amount: 2500, Hours: &eleven},
		{At: "2026-11-28", Amount: 2500, Hours: &eleven},
		{At: "2026-11-29", Amount: 0, Hours: &half},
	}}
	if _, err := prepareRecharges(&c); err != nil || c.TotalHours != 22.5 || c.TotalCost != 5000 || c.Recharges[0].At != "2026-11-26" {
		t.Fatalf("invalid totals or date: %+v, %v", c, err)
	}
	c.Recharges = c.Recharges[:1]
	if _, err := prepareRecharges(&c); err != nil || c.TotalHours != 11 || c.TotalCost != 2500 {
		t.Fatal("removed row still counted")
	}
	c.Recharges[0].Hours = nil
	if _, err := prepareRecharges(&c); err != nil || c.TotalHours != 11 {
		t.Fatal("lost legacy hours")
	}
	for _, h := range []float64{-1, 1.234} {
		c.Recharges[0].Hours = &h
		if _, err := prepareRecharges(&c); err == nil {
			t.Fatal("invalid hours accepted")
		}
	}
}

func TestGiftHours(t *testing.T) {
	paid, zero := 10.25, 0.0
	c := model.CoachHour{Recharges: []model.Recharge{
		{Hours: &paid, GiftHours: 1.25, Amount: 500},
		{Hours: &zero, GiftHours: 0.5},
	}}
	for i := 0; i < 2; i++ {
		if _, err := prepareRecharges(&c); err != nil || c.TotalHours != 12 || c.TotalCost != 500 {
			t.Fatalf("gift counted incorrectly: %+v, %v", c, err)
		}
	}
	for _, gift := range []float64{-1, 0.001, 99999999.99} {
		c.Recharges[0].GiftHours = gift
		if _, err := prepareRecharges(&c); err == nil {
			t.Errorf("accepted invalid gift %v", gift)
		}
	}
}

func TestSharedLessonHours(t *testing.T) {
	l := model.Lesson{FamilyID: "f", UserID: "a", Coach: " 王教练 ", CountHours: true}
	if LessonHoursKey(l) != consumptionKey("a", "王教练") {
		t.Fatal("legacy match failed")
	}
	l.HoursAccountID = "b-account"
	if LessonHoursKey(l) != accountKey("f", "b-account") || LessonHoursKey(l) == accountKey("other", "b-account") {
		t.Fatal("wrong account")
	}
	for _, kind := range []string{"自主练习", "体验课", "私教课"} {
		l.Kind = kind
		l.CountHours = kind != "私教课"
		if LessonHoursKey(l) != "" {
			t.Errorf("unexpected deduction for %s", kind)
		}
	}
}
