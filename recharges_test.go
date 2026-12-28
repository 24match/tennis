package main

import "testing"

func TestRechargeTotal(t *testing.T) {
	c := CoachHour{TotalCost: 5000}
	if data, err := c.prepareRecharges(); err != nil || data != nil || c.TotalCost != 5000 {
		t.Fatal("legacy balance changed")
	}
	c.Recharges = []Recharge{{At: "2025-12-31T23:59", Amount: 0.10}, {At: "2026-01-01T00:00", Amount: 0.20}}
	if _, err := c.prepareRecharges(); err != nil || c.TotalCost != 0.30 {
		t.Fatalf("unexpected total %v, error %v", c.TotalCost, err)
	}
	c.Recharges = []Recharge{}
	if _, err := c.prepareRecharges(); err != nil || c.TotalCost != 0 {
		t.Fatal("removing all payments did not reset the total")
	}
}

func TestInvalidRecharge(t *testing.T) {
	for _, payment := range []Recharge{
		{At: "2026-02-29T10:00", Amount: 50},
		{At: "2026-12-01T24:00", Amount: 50},
		{At: "2026-12-01T10:00", Amount: -1},
		{At: "2026-12-01T10:00", Amount: 10.123},
	} {
		c := CoachHour{Recharges: []Recharge{payment}}
		if _, err := c.prepareRecharges(); err == nil {
			t.Errorf("accepted invalid payment %+v", payment)
		}
	}
}

func TestRechargeHours(t *testing.T) {
	eleven, half := 11.0, 0.5
	c := CoachHour{TotalHours: 99, Recharges: []Recharge{
		{At: "2026-11-26T09:41", Amount: 2500, Hours: &eleven},
		{At: "2026-11-28", Amount: 2500, Hours: &eleven},
		{At: "2026-11-29", Amount: 0, Hours: &half},
	}}
	if _, err := c.prepareRecharges(); err != nil || c.TotalHours != 22.5 || c.TotalCost != 5000 || c.Recharges[0].At != "2026-11-26" {
		t.Fatalf("invalid totals or date: %+v, %v", c, err)
	}
	c.Recharges = c.Recharges[:1]
	if _, err := c.prepareRecharges(); err != nil || c.TotalHours != 11 || c.TotalCost != 2500 {
		t.Fatal("removed row still counted")
	}
	c.Recharges[0].Hours = nil
	if _, err := c.prepareRecharges(); err != nil || c.TotalHours != 11 {
		t.Fatal("lost legacy hours")
	}
	for _, h := range []float64{-1, 1.234} {
		c.Recharges[0].Hours = &h
		if _, err := c.prepareRecharges(); err == nil {
			t.Fatal("invalid hours accepted")
		}
	}
}
