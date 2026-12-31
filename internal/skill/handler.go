package skill

import (
	"database/sql"
	"net/http"

	"tennis-journal/internal/httpx"
	"tennis-journal/internal/model"
)

func Create(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	var v model.Skill
	if !httpx.DecodeJSON(w, r, &v) {
		return
	}
	if v.ID == "" {
		v.ID = model.NewID()
	}
	if err := Upsert(r.Context(), db, v); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, v)
}

func Update(w http.ResponseWriter, r *http.Request, db *sql.DB, id string) {
	var v model.Skill
	if !httpx.DecodeJSON(w, r, &v) {
		return
	}
	v.ID = id
	if err := Upsert(r.Context(), db, v); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, v)
}
