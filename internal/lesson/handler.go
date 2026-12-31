package lesson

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
	var v model.Lesson
	if !httpx.DecodeJSON(w, r, &v) {
		return
	}
	v.ID = model.NewID()
	v.FamilyID, v.UserID = "", ""
	if v.CreatedAt == "" {
		v.CreatedAt = time.Now().UTC().Format(time.RFC3339)
	}
	if v.Skills == nil {
		v.Skills = []model.LessonSkill{}
	}
	v.Cost = 0
	access.TagOwner(sc, &v.FamilyID, &v.UserID)
	if status, err := saveLesson(r.Context(), db, &v); err != nil {
		httpx.WriteError(w, status, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, v)
}

func Update(w http.ResponseWriter, r *http.Request, db *sql.DB, sc access.Scope, id string) {
	var v model.Lesson
	if !httpx.DecodeJSON(w, r, &v) {
		return
	}
	fam, uid, found, err := access.RecordOwner(r.Context(), db, "lessons", id)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	if found && !access.CanModify(sc, fam, uid) {
		httpx.WriteError(w, http.StatusForbidden, fmt.Errorf("只能修改自己的记录"))
		return
	}
	if !found {
		httpx.WriteError(w, http.StatusNotFound, fmt.Errorf("课程不存在"))
		return
	}
	v.ID = id
	v.Cost = 0
	v.FamilyID, v.UserID = fam, uid
	access.TagOwner(sc, &v.FamilyID, &v.UserID)
	if status, err := saveLesson(r.Context(), db, &v); err != nil {
		httpx.WriteError(w, status, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, v)
}
