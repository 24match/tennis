package racket

import (
	"context"
	"strings"

	"tennis-journal/internal/access"
	"tennis-journal/internal/database"
	"tennis-journal/internal/model"
)

func Upsert(ctx context.Context, q database.Execer, r model.Racket) error {
	if strings.TrimSpace(r.Category) == "" {
		r.Category = "网球拍"
	}
	result, err := q.ExecContext(ctx, `
		INSERT INTO rackets (id, buy_date, brand, model, cost, shop, strings, notes,
		                     created_at, family_id, user_id, category)
		VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8,$9::timestamptz,$10,$11,$12)
		ON CONFLICT (id) DO UPDATE SET
			category=EXCLUDED.category, buy_date=EXCLUDED.buy_date, brand=EXCLUDED.brand, model=EXCLUDED.model,
			cost=EXCLUDED.cost, shop=EXCLUDED.shop, strings=EXCLUDED.strings,
			notes=EXCLUDED.notes, family_id=EXCLUDED.family_id, user_id=EXCLUDED.user_id,
			updated_at=now()
			WHERE rackets.family_id=EXCLUDED.family_id AND rackets.user_id=EXCLUDED.user_id`,
		r.ID, database.DateOrToday(r.BuyDate), r.Brand, r.Model, r.Cost, r.Shop, r.Strings, r.Notes,
		database.TsOrNow(r.CreatedAt), r.FamilyID, r.UserID, r.Category)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n == 0 {
		return access.ErrOwnerMismatch
	}
	return err
}
