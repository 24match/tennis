package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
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

func TestProtectedRoutes(t *testing.T) {
	router := app.Router(nil, webRoot(), appVersion)
	for _, path := range []string{
		"auth/password", "families", "users", "users/reset-password", "family-users",
		"hours", "sessions", "state", "pages/dashboard",
		"lessons", "bookings", "rackets", "skills", "lessons/id", "bookings/id", "rackets/id", "skills/id",
	} {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequest("GET", "/api/"+path, nil))
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s: got %d", path, rec.Code)
		}
	}
}

// 独立连接只搜索本次创建的 schema，避免恢复测试触及已有表。
func isolatedDB(t *testing.T) *sql.DB {
	t.Helper()
	raw := os.Getenv("TENNIS_TEST_DATABASE_URL")
	if raw == "" {
		t.Skip("set TENNIS_TEST_DATABASE_URL to run isolated integration tests")
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "postgres" && u.Scheme != "postgresql") {
		t.Fatal("expected PostgreSQL test URL")
	}
	schema := fmt.Sprintf("tennis_test_%d", time.Now().UnixNano())
	q := u.Query()
	q.Set("search_path", schema)
	u.RawQuery = q.Encode()
	db, err := sql.Open("postgres", u.String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	if _, err = db.Exec("CREATE SCHEMA " + schema); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := db.Exec("DROP SCHEMA " + schema + " CASCADE"); err != nil {
			t.Error(err)
		}
	})
	var current string
	if err = db.QueryRow("SELECT current_schema()").Scan(&current); err != nil || current != schema {
		t.Fatal("unexpected schema", err)
	}
	if err = database.Migrate(context.Background(), db, schemaSQL); err != nil {
		t.Fatal(err)
	}
	return db
}

func TestFamilyRecords(t *testing.T) {
	db := isolatedDB(t)
	if _, err := db.Exec(`INSERT INTO families(id,name) VALUES ('f','Home'),('g','Other');
 INSERT INTO users(id,family_id,username,role,pass_hash) VALUES
 ('a','f','Alice','member','x'),('b','g','Bob','member','x'),('s',NULL,'Admin','super','x');
 INSERT INTO sessions(token,user_id,expires_at) SELECT id,id,now()+interval '1 hour' FROM users;`); err != nil {
		t.Fatal(err)
	}
	router := app.Router(db, webRoot(), appVersion)
	request := func(token, method, path, body string, want int) string {
		t.Helper()
		req := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		req.AddCookie(&http.Cookie{Name: auth.SessionCookie, Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, rec.Code, want, rec.Body.String())
		}
		return rec.Body.String()
	}
	request("a", "PUT", "state", "{}", 403)
	request("s", "POST", "sessions", `{"booking":{"name":"Court"}}`, 400)
	request("a", "POST", "sessions", `{"booking":{"name":"Court"},"lesson":{"duration":-1}}`, 400)
	if got := request("a", "GET", "bookings", "", 200); strings.TrimSpace(got) != "[]" {
		t.Fatal("partial session persisted", got)
	}
	for _, resource := range []string{"bookings", "rackets"} {
		payload := `{"id":"rec","userId":"b","familyId":"g","name":"Court","status":"done"}`
		request("a", "POST", resource+"?family=g", payload, 201)
		request("b", "POST", resource, payload, 403)
		request("b", "PUT", resource+"/rec", payload, 403)
		request("b", "DELETE", resource+"/rec", "", 403)
		request("b", "GET", resource+"/rec", "", 404)
		request("a", "GET", resource+"/rec", "", 200)
	}
	request("a", "POST", "hours", `{"coach":" A ","totalCost":123.45,"totalHours":10}`, 200)
	request("a", "POST", "hours", `{"coach":"B","totalHours":1}`, 200)
	request("a", "POST", "lessons", `{"duration":60,"coach":"A","countHours":true,"cost":300}`, 201)
	var id string
	if err := db.QueryRow("SELECT id FROM coach_hours WHERE coach='A'").Scan(&id); err != nil {
		t.Fatal(err)
	}
	rename := func(coach string, status int) {
		request("a", "POST", "hours", fmt.Sprintf(`{"id":%q,"coach":%q,"totalHours":10,"totalCost":123.45}`, id, coach), status)
	}
	rename(" B ", 409)
	check := func(coach string) string {
		t.Helper()
		body := request("s", "GET", "state?family=f", "", 200)
		var st state.State
		if err := json.Unmarshal([]byte(body), &st); err != nil {
			t.Fatal(err)
		}
		if len(st.Bookings) != 1 || len(st.Rackets) != 1 || len(st.Lessons) != 1 || st.Lessons[0].Coach != coach || st.Lessons[0].UserID != "a" || st.Summary.Family.Spend != 123.45 {
			t.Fatalf("unexpected state: %s", body)
		}
		for _, a := range st.Hours.Family {
			if a.ID == id && a.Coach == coach && a.UsedHours == 1 && a.TotalCost == 123.45 {
				return body
			}
		}
		t.Fatal("account mismatch", body)
		return ""
	}
	check("A")
	rename("C", 200)
	backup := check("C")
	request("s", "PUT", "state?family=f", `{"lessons":[{"id":"bad","userId":"b"}]}`, 500)
	check("C")
	request("s", "PUT", "state?family=f", "{}", 200)
	request("a", "GET", "bookings/rec", "", 404)
	request("s", "PUT", "state?family=f", backup, 200)
	check("C")
}

func TestAccountLifecycle(t *testing.T) {
	router := app.Router(isolatedDB(t), webRoot(), appVersion)
	call := func(cookie *http.Cookie, method, path, body string, want int) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		if cookie != nil {
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, rec.Code, want, rec.Body.String())
		}
		return rec
	}
	sessionCookie := func(rec *httptest.ResponseRecorder) *http.Cookie {
		t.Helper()
		for _, c := range rec.Result().Cookies() {
			if c.Name == auth.SessionCookie && c.HttpOnly && c.Value != "" {
				return c
			}
		}
		t.Fatal("missing login cookie")
		return nil
	}
	admin := sessionCookie(call(nil, "POST", "auth/setup", `{"username":"admin","password":"setup-test"}`, 201))
	var family model.Family
	if err := json.Unmarshal(call(admin, "POST", "families", `{"name":"Home"}`, 201).Body.Bytes(), &family); err != nil {
		t.Fatal(err)
	}
	var member model.User
	create := fmt.Sprintf(`{"familyId":%q,"username":"alice","password":"login-test"}`, family.ID)
	if err := json.Unmarshal(call(admin, "POST", "users", create, 201).Body.Bytes(), &member); err != nil {
		t.Fatal(err)
	}
	call(admin, "GET", "users?familyId="+family.ID, "", 200)
	cookie := sessionCookie(call(nil, "POST", "auth/login", `{"username":"alice","password":"login-test"}`, 200))
	call(cookie, "GET", "users", "", 403)
	call(cookie, "GET", "family-users", "", 200)
	call(admin, "POST", "users/reset-password", fmt.Sprintf(`{"userId":%q}`, member.ID), 200)
	call(cookie, "GET", "family-users", "", 401)
	call(admin, "DELETE", "families?id="+family.ID, "", 200)
	call(admin, "POST", "auth/logout", "", 200)
	call(admin, "GET", "families", "", 401)
}
