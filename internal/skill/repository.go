package skill

import (
	"context"

	"tennis-journal/internal/database"
	"tennis-journal/internal/model"
)

func Upsert(ctx context.Context, q database.Execer, s model.Skill) error {
	_, err := q.ExecContext(ctx, `
		INSERT INTO skills (id, name, category, target_level, note, sort_order)
		VALUES ($1,$2,$3,$4,$5,$6)
		ON CONFLICT (id) DO UPDATE SET
			name=EXCLUDED.name, category=EXCLUDED.category,
			target_level=EXCLUDED.target_level, note=EXCLUDED.note,
			sort_order=EXCLUDED.sort_order, updated_at=now()`,
		s.ID, s.Name, s.Category, s.Target, s.Note, s.Order)
	return err
}
