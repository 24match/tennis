package hours

import (
	"strings"

	"tennis-journal/internal/model"
)

// consumptionKey 把「用户 + 教练」拼成统计键，教练名统一去空格。
func consumptionKey(userID, coach string) string {
	return userID + "\x00" + strings.TrimSpace(coach)
}

func accountKey(family, id string) string {
	return "\x00" + family + "\x00" + id
}

func LessonHoursKey(l model.Lesson) string {
	if !l.CountHours || l.UserID == "" || l.Kind == "体验课" || l.Kind == "自主练习" {
		return ""
	}
	if l.HoursAccountID != "" {
		return accountKey(l.FamilyID, l.HoursAccountID)
	}
	return consumptionKey(l.UserID, l.Coach)
}

// accountOf 由一条教练账户和累计消耗算出完整学时账户。
func accountOf(c model.CoachHour, name string, usedMin, count int) model.CoachHourAccount {
	used := float64(usedMin) / 60.0 // 分钟 → 小时
	left := c.TotalHours - used
	if left < 0 {
		left = 0 // 剩余不为负；超额在界面另行提示
	}
	return model.CoachHourAccount{
		CoachHour: c, DisplayName: name, UsedHours: used,
		RemainingHours: left, LessonCount: count,
	}
}
