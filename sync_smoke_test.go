package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"tennis-journal/internal/app"
	"tennis-journal/internal/auth"
	"tennis-journal/internal/database"
	"tennis-journal/internal/model"
	"tennis-journal/internal/state"
)

// TestSyncPartnerBookingSmoke 在真实数据库上验证同行家人同步的完整链路，
// 测试数据以 zz-smoke- 前缀创建并在结束时清理。
// 只有在显式设置 TENNIS_JOURNAL_LIVE_TEST=1 且配好数据库连接时才执行。
func TestSyncPartnerBookingSmoke(t *testing.T) {
	if os.Getenv("TENNIS_JOURNAL_LIVE_TEST") != "1" {
		t.Skip("需要 TENNIS_JOURNAL_LIVE_TEST=1 与真实数据库连接")
	}
	db, err := database.Open()
	if err != nil {
		t.Skipf("无法连接数据库：%v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	router := app.Router(db, webRoot(), appVersion)
	ctx := context.Background()
	suffix := fmt.Sprintf("%d", time.Now().UnixNano())
	famID := "zz-smoke-fam-" + suffix
	userA := "zz-smoke-a-" + suffix
	userB := "zz-smoke-b-" + suffix
	tokA := "zz-smoke-toka-" + suffix
	tokB := "zz-smoke-tokb-" + suffix

	cleanup := func() {
		_, _ = db.ExecContext(ctx, `DELETE FROM bookings WHERE family_id=$1`, famID)
		_, _ = db.ExecContext(ctx, `DELETE FROM sessions WHERE token IN ($1,$2)`, tokA, tokB)
		_, _ = db.ExecContext(ctx, `DELETE FROM users WHERE id IN ($1,$2)`, userA, userB)
		_, _ = db.ExecContext(ctx, `DELETE FROM families WHERE id=$1`, famID)
	}
	cleanup()
	t.Cleanup(cleanup)

	if _, err := db.ExecContext(ctx, `INSERT INTO families (id,name) VALUES ($1,$2)`, famID, "同步冒烟家庭"); err != nil {
		t.Fatal(err)
	}
	for _, u := range []struct{ id, name, token string }{
		{userA, "哥哥", tokA}, {userB, "妹妹", tokB},
	} {
		if _, err := db.ExecContext(ctx,
			`INSERT INTO users (id,family_id,username,display_name,role,pass_hash) VALUES ($1,$2,$3,$4,'member','x')`,
			u.id, famID, u.id, u.name); err != nil {
			t.Fatal(err)
		}
		if _, err := db.ExecContext(ctx,
			`INSERT INTO sessions (token,user_id,expires_at) VALUES ($1,$2,now()+interval '1 hour')`,
			u.token, u.id); err != nil {
			t.Fatal(err)
		}
	}

	// 1. 下拉候选只含同家庭成员
	req := httptest.NewRequest(http.MethodGet, "/api/family-users", nil)
	req.AddCookie(&http.Cookie{Name: auth.SessionCookie, Value: tokA})
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("family-users 状态码 = %d, body=%s", rec.Code, rec.Body.String())
	}
	var users []model.User
	if err := json.Unmarshal(rec.Body.Bytes(), &users); err != nil {
		t.Fatal(err)
	}
	if len(users) != 2 {
		t.Fatalf("期望 2 个同家庭成员，实际 %d", len(users))
	}

	post := func(token string, payload map[string]interface{}) *httptest.ResponseRecorder {
		raw, _ := json.Marshal(payload)
		r := httptest.NewRequest(http.MethodPost, "/api/sessions", bytes.NewReader(raw))
		r.AddCookie(&http.Cookie{Name: auth.SessionCookie, Value: token})
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		return w
	}
	booking := map[string]interface{}{
		"date": "2026-12-30", "name": "同步测试球场", "type": "outdoor", "surface": "硬地",
		"timeSlot": "10:00-11:00", "duration": 60, "cost": 25, "status": "done", "partners": "妹妹",
	}
	w := post(tokA, map[string]interface{}{"booking": booking, "partnerUserId": userB})
	if w.Code != http.StatusOK {
		t.Fatalf("创建同步记录失败: %d %s", w.Code, w.Body.String())
	}
	var created struct {
		BookingID string `json:"bookingId"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &created)
	if created.BookingID == "" {
		t.Fatal("未返回 bookingId")
	}

	var copyID, copyPartners, copyUser string
	var copyDuration int
	checkCopy := func(wantCount int) {
		t.Helper()
		rows, err := db.QueryContext(ctx,
			`SELECT id, user_id, duration_min, partners FROM bookings WHERE synced_from=$1`, created.BookingID)
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		n := 0
		for rows.Next() {
			n++
			if err := rows.Scan(&copyID, &copyUser, &copyDuration, &copyPartners); err != nil {
				t.Fatal(err)
			}
		}
		if n != wantCount {
			t.Fatalf("同步副本数 = %d，期望 %d", n, wantCount)
		}
	}
	checkCopy(1)
	if copyUser != userB || copyPartners != "哥哥" || copyDuration != 60 {
		t.Fatalf("副本内容不符: user=%s partners=%s duration=%d", copyUser, copyPartners, copyDuration)
	}
	var origPartnerID string
	if err := db.QueryRowContext(ctx, `SELECT partner_user_id FROM bookings WHERE id=$1`, created.BookingID).Scan(&origPartnerID); err != nil {
		t.Fatal(err)
	}
	if origPartnerID != userB {
		t.Fatalf("原记录 partner_user_id = %q, 期望 %q", origPartnerID, userB)
	}

	// 2. 编辑原场地后副本内容同步刷新
	booking["id"] = created.BookingID
	booking["duration"] = 90
	w = post(tokA, map[string]interface{}{"booking": booking, "partnerUserId": userB})
	if w.Code != http.StatusOK {
		t.Fatalf("编辑同步记录失败: %d %s", w.Code, w.Body.String())
	}
	checkCopy(1)
	if copyDuration != 90 {
		t.Fatalf("编辑后副本时长 = %d, 期望 90", copyDuration)
	}

	// 3. 家人登录后能在自己的明细中看到同步副本
	req = httptest.NewRequest(http.MethodGet, "/api/state", nil)
	req.AddCookie(&http.Cookie{Name: auth.SessionCookie, Value: tokB})
	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	var st state.State
	if err := json.Unmarshal(rec.Body.Bytes(), &st); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, b := range st.Bookings {
		if b.ID == copyID && b.SyncedFrom == created.BookingID && b.Partners == "哥哥" {
			found = true
		}
	}
	if !found {
		t.Fatal("家人明细中看不到同步副本")
	}

	// 4. 清除同行后副本被删除
	booking["partners"] = "外部球友"
	w = post(tokA, map[string]interface{}{"booking": booking, "partnerUserId": ""})
	if w.Code != http.StatusOK {
		t.Fatalf("清除同行失败: %d %s", w.Code, w.Body.String())
	}
	checkCopy(0)

	// 5. 重新同步给家人后删除原场地，副本级联清除
	w = post(tokA, map[string]interface{}{"booking": booking, "partnerUserId": userB})
	if w.Code != http.StatusOK {
		t.Fatalf("重新同步失败: %d %s", w.Code, w.Body.String())
	}
	checkCopy(1)
	delReq := httptest.NewRequest(http.MethodDelete, "/api/bookings/"+created.BookingID, nil)
	delReq.AddCookie(&http.Cookie{Name: auth.SessionCookie, Value: tokA})
	delRec := httptest.NewRecorder()
	router.ServeHTTP(delRec, delReq)
	if delRec.Code != http.StatusOK || !strings.Contains(delRec.Body.String(), `"ok":true`) {
		t.Fatalf("删除原场地失败: %d %s", delRec.Code, delRec.Body.String())
	}
	checkCopy(0)
}
