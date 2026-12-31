package booking

import (
	"context"
	"database/sql"

	"tennis-journal/internal/access"
	"tennis-journal/internal/database"
	"tennis-journal/internal/model"
)

func Upsert(ctx context.Context, q database.Execer, b model.Booking) error {
	result, err := q.ExecContext(ctx, `
		INSERT INTO bookings (id, play_date, name, court_type, surface, city, address,
		                      map_url, time_slot, duration_min, cost, status, partners, notes,
		                      created_at, family_id, user_id, synced_from, partner_user_id)
		VALUES ($1,$2::date,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::timestamptz,$16,$17,$18,$19)
		ON CONFLICT (id) DO UPDATE SET
			play_date=EXCLUDED.play_date, name=EXCLUDED.name, court_type=EXCLUDED.court_type,
			surface=EXCLUDED.surface, city=EXCLUDED.city, address=EXCLUDED.address,
			map_url=EXCLUDED.map_url, time_slot=EXCLUDED.time_slot,
			duration_min=EXCLUDED.duration_min, cost=EXCLUDED.cost, status=EXCLUDED.status,
			partners=EXCLUDED.partners, notes=EXCLUDED.notes,
			family_id=EXCLUDED.family_id, user_id=EXCLUDED.user_id,
			synced_from=EXCLUDED.synced_from, partner_user_id=EXCLUDED.partner_user_id,
			updated_at=now()
			WHERE bookings.family_id=EXCLUDED.family_id AND bookings.user_id=EXCLUDED.user_id`,
		b.ID, database.DateOrToday(b.Date), b.Name, b.Type, b.Surface, b.City, b.Address,
		b.MapURL, b.TimeSlot, b.Duration, b.Cost, b.Status, b.Partners, b.Notes,
		database.TsOrNow(b.CreatedAt), b.FamilyID, b.UserID, b.SyncedFrom, b.PartnerUserID)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n == 0 {
		return access.ErrOwnerMismatch
	}
	return err
}

// Delete 在同一条语句中删除原记录及其同行副本。
func Delete(ctx context.Context, db *sql.DB, id string) error {
	_, err := db.ExecContext(ctx, `DELETE FROM bookings WHERE id=$1 OR synced_from=$1`, id)
	return err
}
