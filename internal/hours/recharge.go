package hours

import (
	"encoding/json"
	"fmt"
	"math"
	"time"

	"tennis-journal/internal/model"
)

// 旧备份没有明细，保留其原累计金额。新数据由明细按分累加。
func prepareRecharges(c *model.CoachHour) (interface{}, error) {
	if c.Recharges == nil {
		if c.TotalCost < 0 {
			return nil, fmt.Errorf("累计充值金额不能为负数")
		}
		return nil, nil
	}
	var total, hundredths int64
	withHours := 0
	for i, r := range c.Recharges {
		if r.At != "" {
			layout := "2006-01-02"
			if len(r.At) > len(layout) {
				layout = "2006-01-02T15:04"
			}
			date, err := time.Parse(layout, r.At)
			if err != nil || date.Year() == 0 {
				return nil, fmt.Errorf("充值日期格式不正确")
			}
			c.Recharges[i].At = date.Format("2006-01-02")
		}
		cents := math.Round(r.Amount * 100)
		gift := math.Round(r.GiftHours * 100)
		if r.GiftHours < 0 || gift > 9999999999 || math.Abs(r.GiftHours*100-gift) > 0.00001 {
			return nil, fmt.Errorf("赠送学时不能为负数，最多保留两位小数")
		}
		if r.Hours == nil && gift > 0 {
			return nil, fmt.Errorf("请填写购买学时，纯赠送请填 0")
		}
		if r.Hours != nil {
			h := math.Round(*r.Hours * 100)
			if h < 0 || h > 9999999999 || math.Abs(*r.Hours*100-h) > 0.00001 {
				return nil, fmt.Errorf("购买学时不能为负数，最多保留两位小数")
			}
			hundredths += int64(h) + int64(gift)
			withHours++
		}
		if cents < 0 || cents > 999999999999 || math.Abs(r.Amount*100-cents) > 0.0001 {
			return nil, fmt.Errorf("充值金额不能为负数，最多保留两位小数")
		}
		if cents == 0 && gift == 0 && (r.Hours == nil || *r.Hours == 0) {
			return nil, fmt.Errorf("请填写充值金额、购买学时或赠送学时")
		}
		total += int64(cents)
	}
	if total > 999999999999 {
		return nil, fmt.Errorf("累计充值金额超出范围")
	}
	if withHours > 0 && withHours != len(c.Recharges) {
		return nil, fmt.Errorf("请补全每笔购买学时")
	}
	if hundredths > 9999999999 {
		return nil, fmt.Errorf("总学时超出范围")
	}
	// 老备份只有账户总学时，不为多笔充值推算分配比例。
	if withHours > 0 {
		c.TotalHours = float64(hundredths) / 100
	}
	c.TotalCost = float64(total) / 100
	data, err := json.Marshal(c.Recharges)
	return string(data), err
}
