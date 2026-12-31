package access

import (
	"tennis-journal/internal/model"
	"testing"
)

func TestScope(t *testing.T) {
	member := &model.User{ID: "u", Role: "member", FamilyID: "home"}
	admin := &model.User{ID: "s", Role: "super"}
	for _, tc := range []struct {
		name                     string
		user                     *model.User
		requested, family, owner string
		detail, totals           bool
	}{
		{"anonymous", nil, "", "home", "u", false, false},
		{"own", member, "other", "home", "u", true, true},
		{"relative", member, "", "home", "v", false, true},
		{"other family", member, "other", "other", "v", false, false},
		{"all", admin, "", "other", "v", true, true},
		{"selected", admin, "home", "home", "v", true, true},
		{"outside selection", admin, "home", "other", "v", false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			sc := NewScope(tc.user, tc.requested)
			if sc.DetailVisible(tc.family, tc.owner) != tc.detail || CanModify(sc, tc.family, tc.owner) != tc.detail || sc.FamilyMatches(tc.family) != tc.totals {
				t.Fatalf("unexpected visibility for %+v", sc)
			}
		})
	}
}
