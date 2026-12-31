package user

import (
	"context"
	"database/sql"

	"tennis-journal/internal/model"
)

// Members 只返回指定家庭的普通成员。未选择家庭时不查询全站账号。
func Members(ctx context.Context, db *sql.DB, familyID string) ([]model.User, error) {
	return list(ctx, db, familyID, true)
}

func list(ctx context.Context, db *sql.DB, fam string, membersOnly bool) ([]model.User, error) {
	q := `SELECT u.id, u.username, u.display_name, u.role, u.family_id, COALESCE(f.name,''), u.total_hours
			      FROM users u LEFT JOIN families f ON f.id=u.family_id`
	args := []interface{}{}
	if membersOnly && fam == "" {
		return []model.User{}, nil
	}
	if fam != "" {
		q += ` WHERE u.family_id=$1`
		args = append(args, fam)
	}
	if membersOnly {
		q += ` AND u.role='member'`
	}
	q += ` ORDER BY u.created_at`
	rows, err := db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.User{}
	for rows.Next() {
		var x model.User
		var famID sql.NullString
		if err := rows.Scan(&x.ID, &x.Username, &x.DisplayName, &x.Role, &famID, &x.FamilyName, &x.TotalHours); err != nil {
			return nil, err
		}
		x.FamilyID = famID.String
		out = append(out, x)
	}
	return out, rows.Err()
}
