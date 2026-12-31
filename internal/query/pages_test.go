package query

import (
	"context"
	"encoding/json"
	"math"
	"net/url"
	"os"
	"testing"
	"time"

	"tennis-journal/internal/access"
	"tennis-journal/internal/config"
	"tennis-journal/internal/dashboard"
	"tennis-journal/internal/database"
	"tennis-journal/internal/model"
)

func TestPageFilters(t *testing.T) {
	for _, name := range []string{"bookings", "lessons", "rackets", "skills", "hours"} {
		spec, err := listSpec(name, url.Values{"q": {"球场"}})
		if err != nil || spec.order == "" {
			t.Fatalf("invalid spec: %s", name)
		}
	}
	if _, err := listSpec("unknown", nil); err == nil {
		t.Fatal("unknown resource")
	}
	if _, err := listSpec("bookings", url.Values{"link": {"x"}}); err == nil {
		t.Fatal("invalid filter")
	}
}

// 只读集成测试，无需启动服务或迁移数据库。
func TestReadPages(t *testing.T) {
	if os.Getenv("TENNIS_READ_PAGES") != "1" {
		t.Skip("set TENNIS_READ_PAGES=1 to run read-only checks")
	}
	config.LoadDotEnv("../../.env")
	db, err := database.Open()
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx := context.Background()
	rows, err := db.QueryContext(ctx, "SELECT id,role,coalesce(family_id,'') FROM users ORDER BY role LIMIT 12")
	if err != nil {
		t.Fatal(err)
	}
	var scopes []access.Scope
	for rows.Next() {
		u := new(model.User)
		if err = rows.Scan(&u.ID, &u.Role, &u.FamilyID); err != nil {
			t.Fatal(err)
		}
		scopes = append(scopes, access.NewScope(u, ""))
	}
	rows.Close()
	if len(scopes) == 0 {
		t.Skip("no users")
	}
	for _, sc := range scopes {
		if sc.Me.Role == "super" {
			for _, m := range scopes {
				if m.Family != "" {
					scopes = append(scopes, access.NewScope(sc.Me, m.Family))
					break
				}
			}
		}
	}
	for _, sc := range scopes {
		raw, err := dashboard.Read(ctx, db, sc, time.Now().Format("2006-01-02"))
		if err != nil {
			t.Fatal(err)
		}
		var d struct {
			Summary     model.Summary
			Families    []model.Family
			FamilyStats []struct {
				ID             string
				Cents          int64
				Games, Minutes int
			}
			Days             []struct{ Count, Minutes int }
			RemainingHours   float64
			BookingCount     int
			Skills, Accounts []json.RawMessage
			Courts           []struct{ N, Linked int }
		}
		if err = json.Unmarshal(raw, &d); err != nil {
			t.Fatal(err)
		}
		if sc.Me.Role != "super" {
			if len(d.FamilyStats) != 0 || d.RemainingHours != 0 {
				t.Fatal("member received admin statistics")
			}
		} else {
			expected := len(d.Families)
			if sc.Family != "" {
				expected = 1
			}
			if len(d.FamilyStats) != expected {
				t.Fatal("wrong family count in dashboard")
			}
			var games, minutes int
			var cents int64
			for _, row := range d.FamilyStats {
				if sc.Family != "" && sc.Family != row.ID {
					t.Fatal("family statistics outside selected scope")
				}
				games += row.Games
				minutes += row.Minutes
				cents += row.Cents
			}
			for _, day := range d.Days {
				games -= day.Count
				minutes -= day.Minutes
			}
			if games != 0 || minutes != 0 || cents != int64(math.Round(d.Summary.Family.Spend*100)) {
				t.Fatal("family statistics disagree with dashboard totals")
			}
		}
		totals := d.Summary.Mine
		if sc.Me.Role == "super" {
			totals = d.Summary.Family
		}
		n, linked := 0, 0
		for _, c := range d.Courts {
			n += c.N
			linked += c.Linked
		}
		for name, want := range map[string]int{"bookings": n, "lessons": totals.Lessons, "rackets": totals.Rackets, "skills": len(d.Skills), "hours": len(d.Accounts), "linked": linked, "practice": n - linked} {
			query := url.Values{}
			if name == "linked" {
				name = "bookings"
				query.Set("link", "lesson")
			} else if name == "practice" {
				name = "bookings"
				query.Set("link", "practice")
			}
			spec, e := listSpec(name, query)
			if e != nil {
				t.Fatal(e)
			}
			last, err := readPage(ctx, db, sc, spec, 100000000)
			if err != nil || last.Page != 1+(want-1)/pageSize {
				t.Fatalf("%s: invalid last page: %v", name, err)
			}
			seen := map[string]bool{}
			for p := 1; p <= 1+(want-1)/pageSize; p++ {
				got, e := readPage(ctx, db, sc, spec, p)
				if e != nil {
					t.Fatalf("%s: %v", name, e)
				}
				var items []struct{ ID, UserID, FamilyID string }
				if e = json.Unmarshal(got.Items, &items); e != nil {
					t.Fatal(e)
				}
				if got.Total != want || got.Page != p || len(items) > pageSize {
					t.Fatalf("%s: inconsistent page", name)
				}
				for _, item := range items {
					if seen[item.ID] || item.ID == "" {
						t.Fatal("duplicate/missing id")
					}
					seen[item.ID] = true
					if name != "skills" && name != "hours" && !sc.DetailVisible(item.FamilyID, item.UserID) {
						t.Fatal("scope violation")
					}
				}
			}
			if len(seen) != want {
				t.Fatalf("%s: missing records", name)
			}
		}
	}
}
