package records

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"strings"
	"time"

	"tennis-journal/internal/access"
	"tennis-journal/internal/auth"
	"tennis-journal/internal/booking"
	"tennis-journal/internal/httpx"
	"tennis-journal/internal/lesson"
	"tennis-journal/internal/racket"
	"tennis-journal/internal/skill"
	"tennis-journal/internal/state"
)

// CollectionHandler 处理 /api/{resource} 的列表与新增。
func CollectionHandler(db *sql.DB, resource string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		sc := auth.ScopeOf(r)

		switch r.Method {
		case http.MethodGet:
			st, err := state.Read(ctx, db, sc)
			if err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			switch resource {
			case "lessons":
				httpx.WriteJSON(w, http.StatusOK, st.Lessons)
			case "bookings":
				httpx.WriteJSON(w, http.StatusOK, st.Bookings)
			case "rackets":
				httpx.WriteJSON(w, http.StatusOK, st.Rackets)
			default:
				httpx.WriteJSON(w, http.StatusOK, st.Skills)
			}

		case http.MethodPost:
			if access.SuperNeedsFamily(sc) && resource != "skills" {
				httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("请先在上方选择一个家庭，再添加记录"))
				return
			}
			switch resource {
			case "lessons":
				lesson.Create(w, r.WithContext(ctx), db, sc)
			case "bookings":
				booking.Create(w, r.WithContext(ctx), db, sc)
			case "rackets":
				racket.Create(w, r.WithContext(ctx), db, sc)
			case "skills":
				skill.Create(w, r.WithContext(ctx), db)
			}
		default:
			httpx.WriteError(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
		}
	}
}

// ItemHandler 处理 /api/{resource}/{id} 的单条读、改、删。
func ItemHandler(db *sql.DB, resource string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/"+resource+"/"), "/")
		if id == "" || strings.Contains(id, "/") {
			httpx.WriteError(w, http.StatusBadRequest, fmt.Errorf("缺少记录 id"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		sc := auth.ScopeOf(r)

		switch r.Method {
		case http.MethodGet:
			st, err := state.Read(ctx, db, sc)
			if err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			switch resource {
			case "lessons":
				for _, v := range st.Lessons {
					if v.ID == id {
						httpx.WriteJSON(w, http.StatusOK, v)
						return
					}
				}
			case "bookings":
				for _, v := range st.Bookings {
					if v.ID == id {
						httpx.WriteJSON(w, http.StatusOK, v)
						return
					}
				}
			case "rackets":
				for _, v := range st.Rackets {
					if v.ID == id {
						httpx.WriteJSON(w, http.StatusOK, v)
						return
					}
				}
			default:
				for _, v := range st.Skills {
					if v.ID == id {
						httpx.WriteJSON(w, http.StatusOK, v)
						return
					}
				}
			}
			httpx.WriteError(w, http.StatusNotFound, fmt.Errorf("记录不存在"))

		case http.MethodPut:
			switch resource {
			case "lessons":
				lesson.Update(w, r.WithContext(ctx), db, sc, id)
			case "bookings":
				booking.Update(w, r.WithContext(ctx), db, sc, id)
			case "rackets":
				racket.Update(w, r.WithContext(ctx), db, sc, id)
			case "skills":
				skill.Update(w, r.WithContext(ctx), db, id)
			}
		case http.MethodDelete:
			if resource == "skills" {
				res, err := db.ExecContext(ctx, `DELETE FROM skills WHERE id=$1`, id)
				if err != nil {
					httpx.WriteError(w, http.StatusInternalServerError, err)
					return
				}
				if n, _ := res.RowsAffected(); n == 0 {
					httpx.WriteError(w, http.StatusNotFound, fmt.Errorf("记录不存在"))
					return
				}
				httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "deleted": id})
				return
			}
			fam, uid, found, err := access.RecordOwner(ctx, db, resource, id)
			if err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			if !found {
				httpx.WriteError(w, http.StatusNotFound, fmt.Errorf("记录不存在"))
				return
			}
			if !access.CanModify(sc, fam, uid) {
				httpx.WriteError(w, http.StatusForbidden, fmt.Errorf("只能删除自己的记录"))
				return
			}
			if resource == "bookings" {
				err = booking.Delete(ctx, db, id)
			} else {
				_, err = db.ExecContext(ctx, `DELETE FROM `+resource+` WHERE id=$1`, id)
			}
			if err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, err)
				return
			}
			httpx.WriteJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "deleted": id})

		default:
			httpx.WriteError(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
		}
	}
}
