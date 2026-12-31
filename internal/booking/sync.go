package booking

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"strings"

	"tennis-journal/internal/access"
	"tennis-journal/internal/model"
)

// SyncPartner 把场地记录同步到所选同家庭同行家人的名下，
// 并维护同步副本：同行变更时删除旧副本，原记录删除时由 Delete 级联清除。
func SyncPartner(ctx context.Context, tx *sql.Tx, sc access.Scope, b model.Booking, partnerUserID string) (int, error) {
	// 同步副本本身不再触发新的同步，避免链式复制
	if b.SyncedFrom != "" {
		return http.StatusOK, nil
	}

	rows, err := tx.QueryContext(ctx, `SELECT id, user_id FROM bookings WHERE synced_from=$1`, b.ID)
	if err != nil {
		return http.StatusInternalServerError, err
	}
	existing := map[string]string{}
	for rows.Next() {
		var id, uid string
		if err := rows.Scan(&id, &uid); err != nil {
			rows.Close()
			return http.StatusInternalServerError, err
		}
		existing[uid] = id
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return http.StatusInternalServerError, err
	}

	if partnerUserID == "" {
		for _, id := range existing {
			if _, err := tx.ExecContext(ctx, `DELETE FROM bookings WHERE id=$1`, id); err != nil {
				return http.StatusInternalServerError, err
			}
		}
		return http.StatusOK, nil
	}

	var fam sql.NullString
	if err := tx.QueryRowContext(ctx, `SELECT family_id FROM users WHERE id=$1`, partnerUserID).
		Scan(&fam); err == sql.ErrNoRows {
		return http.StatusBadRequest, fmt.Errorf("所选同行家人不存在")
	} else if err != nil {
		return http.StatusInternalServerError, err
	}
	if fam.String == "" || fam.String != b.FamilyID {
		return http.StatusForbidden, fmt.Errorf("只能把场地同步给同一家庭的成员")
	}
	if partnerUserID == b.UserID || partnerUserID == sc.Me.ID {
		return http.StatusBadRequest, fmt.Errorf("不能把场地同步给自己")
	}

	for uid, id := range existing {
		if uid != partnerUserID {
			if _, err := tx.ExecContext(ctx, `DELETE FROM bookings WHERE id=$1`, id); err != nil {
				return http.StatusInternalServerError, err
			}
		}
	}

	copyRec := b
	copyRec.ID = model.NewID() + "-s"
	if id, ok := existing[partnerUserID]; ok {
		copyRec.ID = id
	}
	copyRec.UserID = partnerUserID
	copyRec.FamilyID = b.FamilyID
	copyRec.SyncedFrom = b.ID
	copyRec.PartnerUserID = ""
	// 从家人视角看，同行对象是本次记录人
	copyRec.Partners = strings.TrimSpace(sc.Me.DisplayName)
	if copyRec.Partners == "" {
		copyRec.Partners = sc.Me.Username
	}
	if err := Upsert(ctx, tx, copyRec); err != nil {
		return http.StatusInternalServerError, err
	}
	return http.StatusOK, nil
}
