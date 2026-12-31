package family

import (
	"context"
	"database/sql"

	"tennis-journal/internal/model"
)

// List 供管理员家庭管理和整包视图共用。
func List(ctx context.Context, db *sql.DB) ([]model.Family, error) {
	rows, err := db.QueryContext(ctx, `
				SELECT f.id, f.name,
				       (SELECT count(*) FROM users x WHERE x.family_id=f.id)
				FROM families f ORDER BY f.created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Family{}
	for rows.Next() {
		var f model.Family
		if err := rows.Scan(&f.ID, &f.Name, &f.Members); err != nil {
			return nil, err
		}
		out = append(out, f)
	}
	return out, rows.Err()
}
