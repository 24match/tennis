package racket

import (
	"database/sql"
	"fmt"
	"net/http"
	"time"

	"tennis-journal/internal/access"
	"tennis-journal/internal/httpx"
	"tennis-journal/internal/model"
)

func Create(w http.ResponseWriter, r *http.Request, db *sql.DB, sc access.Scope) {
	var v model.Racket
	if !httpx.DecodeJSON(w, r, &v) {
		return
	}
	if v.ID == "" {
		v.ID = model.NewID()
	}
	if v.CreatedAt == "" {
		v.CreatedAt = time.Now().UTC().Format(time.RFC3339)
	}
	v.FamilyID, v.UserID = sc.Family, sc.Me.ID
	if err := Upsert(r.Context(), db, v); err != nil {
		if err == access.ErrOwnerMismatch {
			httpx.WriteError(w, http.StatusForbidden, err)
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, v)
}

func Update(w http.ResponseWriter, r *http.Request, db *sql.DB, sc access.Scope, id string) {
	var v model.Racket
	if !httpx.DecodeJSON(w, r, &v) {
		return
	}
	fam, uid, found, err := access.RecordOwner(r.Context(), db, "rackets", id)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	if found && !access.CanModify(sc, fam, uid) {
		httpx.WriteError(w, http.StatusForbidden, fmt.Errorf("只能修改自己的记录"))
		return
	}
	v.ID = id
	v.FamilyID, v.UserID = fam, uid
	access.TagOwner(sc, &v.FamilyID, &v.UserID)
	if err := Upsert(r.Context(), db, v); err != nil {
		if err == access.ErrOwnerMismatch {
			httpx.WriteError(w, http.StatusForbidden, err)
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, v)
}
