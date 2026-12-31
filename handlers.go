package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
)

func writeJSON(w http.ResponseWriter, code int, v interface{}) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, code int, err error) {
	writeJSON(w, code, map[string]string{"error": err.Error()})
}

func decodeJSON(w http.ResponseWriter, r *http.Request, v interface{}) bool {
	defer r.Body.Close()
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<20)).Decode(v); err != nil {
		writeErr(w, http.StatusBadRequest, fmt.Errorf("请求体不是合法 JSON：%w", err))
		return false
	}
	return true
}

func shortVersion(v string) string {
	if i := strings.Index(v, " on "); i > 0 {
		return v[:i]
	}
	if len(v) > 60 {
		return v[:60]
	}
	return v
}

func healthHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		defer cancel()

		var version string
		if err := db.QueryRowContext(ctx, `SELECT version()`).Scan(&version); err != nil {
			writeErr(w, http.StatusServiceUnavailable, fmt.Errorf("数据库不可用：%w", err))
			return
		}
		counts, err := tableCounts(ctx, db)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"status":      "ok",
			"app_version": appVersion,
			"database":    shortVersion(version),
			"server_time": time.Now().Format("2006-01-02 15:04:05"),
			"counts":      counts,
		})
	}
}

// scopeOf 从请求里解析可见范围：普通用户忽略 family 参数。
func scopeOf(r *http.Request) scope {
	u := currentUser(r)
	return newScope(u, strings.TrimSpace(r.URL.Query().Get("family")))
}

func stateHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		sc := scopeOf(r)

		switch r.Method {
		case http.MethodGet:
			st, err := readStateFor(ctx, db, sc)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			writeJSON(w, http.StatusOK, st)

		case http.MethodPut:
			// 整包替换（导入 / 清空 / 演示数据）只对超级管理员开放，
			// 普通家庭成员没有「数据与连接」页面，也不应该整包覆盖数据库。
			if sc.me == nil || sc.me.Role != "super" {
				writeErr(w, http.StatusForbidden, fmt.Errorf("只有超级管理员可以导入或清空数据"))
				return
			}
			var st State
			if !decodeJSON(w, r, &st) {
				return
			}
			st.ensureSlices()
			if err := applyStateFor(ctx, db, st, sc); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			writeJSON(w, http.StatusOK, map[string]interface{}{
				"ok":       true,
				"lessons":  len(st.Lessons),
				"bookings": len(st.Bookings),
				"rackets":  len(st.Rackets),
				"skills":   len(st.Skills),
			})

		default:
			writeErr(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
		}
	}
}

func newID() string {
	return fmt.Sprintf("r%x", time.Now().UnixNano())
}

// recordOwner 取出某条记录归属，用于编辑/删除时的越权判断。
func recordOwner(ctx context.Context, db *sql.DB, table, id string) (familyID, userID string, found bool, err error) {
	okTable := map[string]bool{"lessons": true, "bookings": true, "rackets": true}[table]
	if !okTable {
		return "", "", false, fmt.Errorf("未知的资源类型")
	}
	err = db.QueryRowContext(ctx,
		`SELECT family_id, user_id FROM `+table+` WHERE id=$1`, id).Scan(&familyID, &userID)
	if err == sql.ErrNoRows {
		return "", "", false, nil
	}
	if err != nil {
		return "", "", false, err
	}
	return familyID, userID, true, nil
}

// canModify 普通用户只能改自己的记录；管理员可以改当前范围内的记录。
func canModify(sc scope, familyID, userID string) bool {
	if sc.me == nil {
		return false
	}
	if sc.me.Role == "super" {
		if sc.family == "" {
			return true
		}
		return familyID == sc.family
	}
	return userID == sc.me.ID
}

// tagOwner 给新记录打上家庭与用户标记。
// 超级管理员不属于任何家庭，记录归属到他当前选中的家庭（未选家庭时由调用方拦截）。
func tagOwner(sc scope, familyID, userID *string) {
	if sc.me == nil {
		return
	}
	if *familyID == "" {
		if sc.me.Role == "super" {
			*familyID = sc.family
		} else {
			*familyID = sc.me.FamilyID
		}
	}
	if *userID == "" {
		*userID = sc.me.ID
	}
}

// superNeedsFamily 超级管理员录入业务数据前必须先选一个家庭，
// 否则记录会没有家庭归属，谁都统计不到。
func superNeedsFamily(sc scope) bool {
	return sc.me != nil && sc.me.Role == "super" && sc.family == ""
}

// saveLessonTx 在已开启的事务里校验扣减账户并写入课程与动作打分，
// 锁定账户直到课程和动作一起写完。
func saveLessonTx(ctx context.Context, tx *sql.Tx, l *Lesson) (int, error) {
	if l.Duration < 0 {
		return http.StatusBadRequest, fmt.Errorf("课程时长不能为负数")
	}
	if l.HoursAccountID != "" {
		err := tx.QueryRowContext(ctx, `SELECT c.coach FROM coach_hours c JOIN users u ON u.id=c.user_id
			WHERE c.id=$1 AND c.family_id=$2 AND $2<>'' AND (u.family_id=$2 OR u.role='super') FOR SHARE OF c`,
			l.HoursAccountID, l.FamilyID).Scan(&l.Coach)
		if err == sql.ErrNoRows {
			// 账户删除后仍能编辑原课程，不将其转扣给同名教练。
			err = tx.QueryRowContext(ctx, `SELECT coach FROM lessons WHERE id=$1 AND user_id=$2 AND family_id=$3 AND hours_account_id=$4`,
				l.ID, l.UserID, l.FamilyID, l.HoursAccountID).Scan(&l.Coach)
			if err == sql.ErrNoRows {
				return http.StatusForbidden, fmt.Errorf("请选择本家庭的有效学时账户")
			}
		}
		if err != nil {
			return http.StatusInternalServerError, err
		}
	}
	if err := upsertLesson(ctx, tx, *l); err != nil {
		return http.StatusInternalServerError, err
	}
	return http.StatusOK, nil
}

// 校验扣减账户与课程同属一个家庭，锁定账户直到课程和动作一起写完。
func saveLesson(ctx context.Context, db *sql.DB, l *Lesson) (int, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return http.StatusInternalServerError, err
	}
	defer tx.Rollback()
	if status, err := saveLessonTx(ctx, tx, l); err != nil {
		return status, err
	}
	if err := tx.Commit(); err != nil {
		return http.StatusInternalServerError, err
	}
	return http.StatusOK, nil
}

// sessionInput 是合并录入弹窗的一次提交内容：
//   - booking 为空时不写场地记录；
//   - lesson 为空且 deleteLessonId 为空时只写场地记录（自主练习）；
//   - deleteLessonId 用于把原课程记录转换为场地记录（课程改自主练习）。
type sessionInput struct {
	Booking        *Booking `json:"booking"`
	Lesson         *Lesson  `json:"lesson"`
	DeleteLessonID string   `json:"deleteLessonId,omitempty"`
	// PartnerUserID 是下拉选中的同家庭同行成员 id；非空时同步场地记录到该成员名下
	PartnerUserID string `json:"partnerUserId,omitempty"`
}

// syncPartnerBooking 把场地记录同步到所选同家庭同行家人的名下，
// 并维护同步副本：同行变更时删除旧副本，原记录删除时由 itemHandler 级联清除。
func syncPartnerBooking(ctx context.Context, tx *sql.Tx, sc scope, b Booking, partnerUserID string) (int, error) {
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
	if partnerUserID == b.UserID || partnerUserID == sc.me.ID {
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
	copyRec.ID = newID() + "-s"
	if id, ok := existing[partnerUserID]; ok {
		copyRec.ID = id
	}
	copyRec.UserID = partnerUserID
	copyRec.FamilyID = b.FamilyID
	copyRec.SyncedFrom = b.ID
	copyRec.PartnerUserID = ""
	// 从家人视角看，同行对象是本次记录人
	copyRec.Partners = strings.TrimSpace(sc.me.DisplayName)
	if copyRec.Partners == "" {
		copyRec.Partners = sc.me.Username
	}
	if err := upsertBooking(ctx, tx, copyRec); err != nil {
		return http.StatusInternalServerError, err
	}
	return http.StatusOK, nil
}

// sessionHandler 合并录入课程与场地：在同一事务里写入场地记录（bookings）
// 与课程记录（lessons），课程会自动关联本次场地；任何一步失败整体回滚。
//
//	POST /api/sessions  { booking, lesson?, deleteLessonId? }
func sessionHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeErr(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		sc := scopeOf(r)

		var in sessionInput
		if !decodeJSON(w, r, &in) {
			return
		}
		if in.Booking == nil && in.Lesson == nil && in.DeleteLessonID == "" {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("缺少要保存的记录"))
			return
		}
		// 新建记录前超管必须先选定家庭；仅编辑或转换已有记录不在这个限制内。
		creating := (in.Booking != nil && in.Booking.ID == "") || (in.Lesson != nil && in.Lesson.ID == "")
		if creating && superNeedsFamily(sc) {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("请先在上方选择一个家庭，再添加记录"))
			return
		}

		tx, err := db.BeginTx(ctx, nil)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		defer tx.Rollback()

		bookingID := ""
		if in.Booking != nil {
			b := *in.Booking
			if b.ID == "" {
				b.ID = newID()
				b.FamilyID, b.UserID = "", ""
				tagOwner(sc, &b.FamilyID, &b.UserID)
			} else {
				fam, uid, found, err := recordOwner(ctx, db, "bookings", b.ID)
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				if !found {
					writeErr(w, http.StatusNotFound, fmt.Errorf("场地记录不存在"))
					return
				}
				if !canModify(sc, fam, uid) {
					writeErr(w, http.StatusForbidden, fmt.Errorf("只能修改自己的记录"))
					return
				}
				b.FamilyID, b.UserID = fam, uid
				if err := tx.QueryRowContext(ctx, `SELECT synced_from FROM bookings WHERE id=$1`, b.ID).Scan(&b.SyncedFrom); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
			}
			if b.CreatedAt == "" {
				b.CreatedAt = time.Now().UTC().Format(time.RFC3339)
			}
			if b.Status == "" {
				b.Status = "done"
			}
			if strings.TrimSpace(b.Name) == "" {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("请填写场地名称"))
				return
			}
			// 原始记录记住选中的同行家人；同步副本不记录，避免链式共享
			if b.SyncedFrom == "" {
				b.PartnerUserID = in.PartnerUserID
			} else {
				b.PartnerUserID = ""
			}
			if err := upsertBooking(ctx, tx, b); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			if status, err := syncPartnerBooking(ctx, tx, sc, b, in.PartnerUserID); err != nil {
				writeErr(w, status, err)
				return
			}
			bookingID = b.ID
		}

		lessonID := ""
		if in.Lesson != nil {
			l := *in.Lesson
			if l.ID == "" {
				l.ID = newID()
				l.FamilyID, l.UserID = "", ""
				tagOwner(sc, &l.FamilyID, &l.UserID)
				if l.CreatedAt == "" {
					l.CreatedAt = time.Now().UTC().Format(time.RFC3339)
				}
				if l.Skills == nil {
					l.Skills = []LessonSkill{}
				}
			} else {
				fam, uid, found, err := recordOwner(ctx, db, "lessons", l.ID)
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				if !found {
					writeErr(w, http.StatusNotFound, fmt.Errorf("课程不存在"))
					return
				}
				if !canModify(sc, fam, uid) {
					writeErr(w, http.StatusForbidden, fmt.Errorf("只能修改自己的记录"))
					return
				}
				l.FamilyID, l.UserID = fam, uid
			}
			l.Cost = 0
			if bookingID != "" {
				l.BookingID = bookingID
			}
			if status, err := saveLessonTx(ctx, tx, &l); err != nil {
				writeErr(w, status, err)
				return
			}
			lessonID = l.ID
		} else if in.DeleteLessonID != "" {
			fam, uid, found, err := recordOwner(ctx, db, "lessons", in.DeleteLessonID)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			if !found {
				writeErr(w, http.StatusNotFound, fmt.Errorf("课程不存在"))
				return
			}
			if !canModify(sc, fam, uid) {
				writeErr(w, http.StatusForbidden, fmt.Errorf("只能删除自己的记录"))
				return
			}
			if _, err := tx.ExecContext(ctx,
				`DELETE FROM lessons WHERE id=$1 AND family_id=$2 AND user_id=$3`,
				in.DeleteLessonID, fam, uid); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
		}

		if err := tx.Commit(); err != nil {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]interface{}{
			"ok":        true,
			"bookingId": bookingID,
			"lessonId":  lessonID,
		})
	}
}

// collectionHandler 处理 /api/{resource} 的列表与新增。
func collectionHandler(db *sql.DB, resource string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		sc := scopeOf(r)

		switch r.Method {
		case http.MethodGet:
			st, err := readStateFor(ctx, db, sc)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			switch resource {
			case "lessons":
				writeJSON(w, http.StatusOK, st.Lessons)
			case "bookings":
				writeJSON(w, http.StatusOK, st.Bookings)
			case "rackets":
				writeJSON(w, http.StatusOK, st.Rackets)
			default:
				writeJSON(w, http.StatusOK, st.Skills)
			}

		case http.MethodPost:
			if superNeedsFamily(sc) && resource != "skills" {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("请先在上方选择一个家庭，再添加记录"))
				return
			}
			switch resource {
			case "lessons":
				var v Lesson
				if !decodeJSON(w, r, &v) {
					return
				}
				v.ID = newID()
				v.FamilyID, v.UserID = "", ""
				if v.CreatedAt == "" {
					v.CreatedAt = time.Now().UTC().Format(time.RFC3339)
				}
				if v.Skills == nil {
					v.Skills = []LessonSkill{}
				}
				v.Cost = 0
				tagOwner(sc, &v.FamilyID, &v.UserID)
				if status, err := saveLesson(ctx, db, &v); err != nil {
					writeErr(w, status, err)
					return
				}
				writeJSON(w, http.StatusCreated, v)
			case "bookings":
				var v Booking
				if !decodeJSON(w, r, &v) {
					return
				}
				if v.ID == "" {
					v.ID = newID()
				}
				if v.CreatedAt == "" {
					v.CreatedAt = time.Now().UTC().Format(time.RFC3339)
				}
				tagOwner(sc, &v.FamilyID, &v.UserID)
				if err := upsertBooking(ctx, db, v); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				writeJSON(w, http.StatusCreated, v)
			case "rackets":
				var v Racket
				if !decodeJSON(w, r, &v) {
					return
				}
				if v.ID == "" {
					v.ID = newID()
				}
				if v.CreatedAt == "" {
					v.CreatedAt = time.Now().UTC().Format(time.RFC3339)
				}
				tagOwner(sc, &v.FamilyID, &v.UserID)
				if err := upsertRacket(ctx, db, v); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				writeJSON(w, http.StatusCreated, v)
			default:
				var v Skill
				if !decodeJSON(w, r, &v) {
					return
				}
				if v.ID == "" {
					v.ID = newID()
				}
				if err := upsertSkill(ctx, db, v); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				writeJSON(w, http.StatusCreated, v)
			}

		default:
			writeErr(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
		}
	}
}

// itemHandler 处理 /api/{resource}/{id} 的单条读、改、删。
func itemHandler(db *sql.DB, resource string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/"+resource+"/"), "/")
		if id == "" || strings.Contains(id, "/") {
			writeErr(w, http.StatusBadRequest, fmt.Errorf("缺少记录 id"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()
		sc := scopeOf(r)

		switch r.Method {
		case http.MethodGet:
			st, err := readStateFor(ctx, db, sc)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			switch resource {
			case "lessons":
				for _, v := range st.Lessons {
					if v.ID == id {
						writeJSON(w, http.StatusOK, v)
						return
					}
				}
			case "bookings":
				for _, v := range st.Bookings {
					if v.ID == id {
						writeJSON(w, http.StatusOK, v)
						return
					}
				}
			case "rackets":
				for _, v := range st.Rackets {
					if v.ID == id {
						writeJSON(w, http.StatusOK, v)
						return
					}
				}
			default:
				for _, v := range st.Skills {
					if v.ID == id {
						writeJSON(w, http.StatusOK, v)
						return
					}
				}
			}
			writeErr(w, http.StatusNotFound, fmt.Errorf("记录不存在"))

		case http.MethodPut:
			switch resource {
			case "lessons":
				var v Lesson
				if !decodeJSON(w, r, &v) {
					return
				}
				fam, uid, found, err := recordOwner(ctx, db, "lessons", id)
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				if found && !canModify(sc, fam, uid) {
					writeErr(w, http.StatusForbidden, fmt.Errorf("只能修改自己的记录"))
					return
				}
				if !found {
					writeErr(w, http.StatusNotFound, fmt.Errorf("课程不存在"))
					return
				}
				v.ID = id
				v.Cost = 0
				v.FamilyID, v.UserID = fam, uid
				tagOwner(sc, &v.FamilyID, &v.UserID)
				if status, err := saveLesson(ctx, db, &v); err != nil {
					writeErr(w, status, err)
					return
				}
				writeJSON(w, http.StatusOK, v)
			case "bookings":
				var v Booking
				if !decodeJSON(w, r, &v) {
					return
				}
				fam, uid, found, err := recordOwner(ctx, db, "bookings", id)
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				if found && !canModify(sc, fam, uid) {
					writeErr(w, http.StatusForbidden, fmt.Errorf("只能修改自己的记录"))
					return
				}
				v.ID = id
				v.FamilyID, v.UserID = fam, uid
				tagOwner(sc, &v.FamilyID, &v.UserID)
				// 同步与同行标记以库里为准，防止编辑时丢失共享关联
				if v.SyncedFrom == "" {
					_ = db.QueryRowContext(ctx,
						`SELECT synced_from, partner_user_id FROM bookings WHERE id=$1`, id).
						Scan(&v.SyncedFrom, &v.PartnerUserID)
				} else {
					v.PartnerUserID = ""
				}
				if err := upsertBooking(ctx, db, v); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				writeJSON(w, http.StatusOK, v)
			case "rackets":
				var v Racket
				if !decodeJSON(w, r, &v) {
					return
				}
				fam, uid, found, err := recordOwner(ctx, db, "rackets", id)
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				if found && !canModify(sc, fam, uid) {
					writeErr(w, http.StatusForbidden, fmt.Errorf("只能修改自己的记录"))
					return
				}
				v.ID = id
				v.FamilyID, v.UserID = fam, uid
				tagOwner(sc, &v.FamilyID, &v.UserID)
				if err := upsertRacket(ctx, db, v); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				writeJSON(w, http.StatusOK, v)
			default:
				var v Skill
				if !decodeJSON(w, r, &v) {
					return
				}
				v.ID = id
				if err := upsertSkill(ctx, db, v); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				writeJSON(w, http.StatusOK, v)
			}

		case http.MethodDelete:
			if resource == "skills" {
				res, err := db.ExecContext(ctx, `DELETE FROM skills WHERE id=$1`, id)
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				if n, _ := res.RowsAffected(); n == 0 {
					writeErr(w, http.StatusNotFound, fmt.Errorf("记录不存在"))
					return
				}
				writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "deleted": id})
				return
			}
			fam, uid, found, err := recordOwner(ctx, db, resource, id)
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			if !found {
				writeErr(w, http.StatusNotFound, fmt.Errorf("记录不存在"))
				return
			}
			if !canModify(sc, fam, uid) {
				writeErr(w, http.StatusForbidden, fmt.Errorf("只能删除自己的记录"))
				return
			}
			if resource == "bookings" {
				tx, err := db.BeginTx(ctx, nil)
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				defer tx.Rollback()
				if _, err := tx.ExecContext(ctx, `DELETE FROM bookings WHERE id=$1`, id); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				// 原场地删除时，一并清掉同步给家人的副本
				if _, err := tx.ExecContext(ctx, `DELETE FROM bookings WHERE synced_from=$1`, id); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				if err := tx.Commit(); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
			} else {
				if _, err := db.ExecContext(ctx, `DELETE FROM `+resource+` WHERE id=$1`, id); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
			}
			writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "deleted": id})

		default:
			writeErr(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
		}
	}
}

// hoursHandler 管理「用户 + 教练」的学时账户。
//
//	POST   /api/hours                  新增账户，或带 id 编辑已有账户
//	DELETE /api/hours?id=...           删除一条账户
//
// 普通成员只能操作自己名下的账户；超级管理员可操作当前可见家庭范围内的任意成员。
// 编辑走 UPDATE BY id，避免「改教练名」时误触 INSERT 造成主键冲突；改名会同步更新该用户课程里的教练名。
func hoursHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
		defer cancel()
		sc := scopeOf(r)

		switch r.Method {
		case http.MethodPost:
			var in CoachHour
			if !decodeJSON(w, r, &in) {
				return
			}
			in.Coach = strings.TrimSpace(in.Coach)
			if in.Coach == "" {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("请填写教练姓名"))
				return
			}
			if in.TotalHours < 0 {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("总学时不能为负数"))
				return
			}
			data, err := in.prepareRecharges()
			if err != nil {
				writeErr(w, http.StatusBadRequest, err)
				return
			}
			if in.ID == "" {
				for _, r := range in.Recharges {
					if r.At == "" {
						writeErr(w, http.StatusBadRequest, fmt.Errorf("请填写充值日期"))
						return
					}
				}
			}

			// 确定账户归属用户
			target := sc.me.ID // 默认自己
			if in.UserID != "" && in.UserID != sc.me.ID {
				if sc.me.Role != "super" {
					writeErr(w, http.StatusForbidden, fmt.Errorf("只能修改自己的学时"))
					return
				}
				var fam sql.NullString
				err := db.QueryRowContext(ctx, `SELECT family_id FROM users WHERE id=$1`, in.UserID).Scan(&fam)
				if err == sql.ErrNoRows {
					writeErr(w, http.StatusNotFound, fmt.Errorf("用户不存在"))
					return
				}
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				if !sc.familyMatches(fam.String) {
					writeErr(w, http.StatusForbidden, fmt.Errorf("该成员不在当前查看的家庭范围内"))
					return
				}
				target = in.UserID
			}

			// 归属家庭：成员用自己家庭的 id；超管代建时用目标用户的家庭
			var familyID string
			var fam sql.NullString
			if err := db.QueryRowContext(ctx, `SELECT family_id FROM users WHERE id=$1`, target).Scan(&fam); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			familyID = fam.String
			if target == sc.me.ID && sc.me.Role == "super" && in.ID == "" {
				if sc.family == "" {
					writeErr(w, http.StatusBadRequest, fmt.Errorf("请先选择家庭"))
					return
				}
				familyID = sc.family
			}

			// 编辑已有账户：按 id 更新，而不是靠 (user_id, coach) 冲突。
			// 否则改名后 (user,新教练) 不冲突会走 INSERT，带着旧 id 触发主键冲突。
			if in.ID != "" {
				var recUser, recFam, oldCoach string
				err := db.QueryRowContext(ctx,
					`SELECT user_id, family_id, coach FROM coach_hours WHERE id=$1`, in.ID).
					Scan(&recUser, &recFam, &oldCoach)
				if err == sql.ErrNoRows {
					writeErr(w, http.StatusNotFound, fmt.Errorf("学时账户不存在"))
					return
				}
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				if !canModify(sc, recFam, recUser) {
					writeErr(w, http.StatusForbidden, fmt.Errorf("只能修改自己或当前范围内的学时账户"))
					return
				}
				// 归属以库里记录为准，防止越权把账户改到别人名下
				target = recUser
				familyID = recFam

				renamed := strings.TrimSpace(oldCoach) != in.Coach
				if renamed {
					// 新教练名若已在该用户下存在另一账户，给出明确提示而不是数据库报错
					var dup int
					if err := db.QueryRowContext(ctx,
						`SELECT count(*) FROM coach_hours WHERE user_id=$1 AND coach=$2 AND id<>$3`,
						target, in.Coach, in.ID).Scan(&dup); err != nil {
						writeErr(w, http.StatusInternalServerError, err)
						return
					}
					if dup > 0 {
						var disp string
						_ = db.QueryRowContext(ctx, `SELECT COALESCE(display_name,username,'') FROM users WHERE id=$1`, target).Scan(&disp)
						writeErr(w, http.StatusConflict, fmt.Errorf("%s 名下已经有教练「%s」的学时账户了，请换个名字或直接编辑那条记录", disp, in.Coach))
						return
					}
				}

				tx, err := db.BeginTx(ctx, nil)
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				defer tx.Rollback()
				result, err := tx.ExecContext(ctx,
					`UPDATE coach_hours SET coach=$1, total_hours=$2, total_cost=$3, note=$4, recharges=$6::jsonb, updated_at=now()
                     WHERE id=$5 AND (updated_at::text=$7 OR ($7='' AND recharges IS NULL))`,
					in.Coach, in.TotalHours, in.TotalCost, in.Note, in.ID, data, in.Revision)
				if err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				if n, err := result.RowsAffected(); err != nil || n == 0 {
					writeErr(w, http.StatusConflict, fmt.Errorf("账户已发生变化，请刷新后重新编辑"))
					return
				}
				// 改教练名时同步更新该用户课程里的教练名，保证已消耗学时不丢失
				if renamed {
					if _, err := tx.ExecContext(ctx,
						`UPDATE lessons SET coach=$1 WHERE (hours_account_id=$4 AND family_id=$5)
						 OR (hours_account_id='' AND user_id=$2 AND btrim(coach)=$3)`,
						in.Coach, target, strings.TrimSpace(oldCoach), in.ID, familyID); err != nil {
						writeErr(w, http.StatusInternalServerError, err)
						return
					}
				}
				if err := tx.Commit(); err != nil {
					writeErr(w, http.StatusInternalServerError, err)
					return
				}
				writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "userId": target, "coach": in.Coach})
				return
			}

			// 新增账户
			c := CoachHour{
				UserID: target, FamilyID: familyID,
				Coach: in.Coach, TotalHours: in.TotalHours, TotalCost: in.TotalCost, Recharges: in.Recharges, Note: in.Note,
			}
			if err := insertCoachHour(ctx, db, c); err != nil {
				if err == errCoachExists {
					writeErr(w, http.StatusConflict, err)
					return
				}
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "userId": target, "coach": in.Coach})

		case http.MethodDelete:
			id := strings.TrimSpace(r.URL.Query().Get("id"))
			if id == "" {
				writeErr(w, http.StatusBadRequest, fmt.Errorf("缺少账户 id"))
				return
			}
			var fam, uid string
			err := db.QueryRowContext(ctx, `SELECT family_id, user_id FROM coach_hours WHERE id=$1`, id).Scan(&fam, &uid)
			if err == sql.ErrNoRows {
				writeErr(w, http.StatusNotFound, fmt.Errorf("学时账户不存在"))
				return
			}
			if err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			if !canModify(sc, fam, uid) {
				writeErr(w, http.StatusForbidden, fmt.Errorf("只能删除自己或当前范围内的学时账户"))
				return
			}
			if _, err := db.ExecContext(ctx, `DELETE FROM coach_hours WHERE id=$1`, id); err != nil {
				writeErr(w, http.StatusInternalServerError, err)
				return
			}
			writeJSON(w, http.StatusOK, map[string]interface{}{"ok": true, "deleted": id})

		default:
			writeErr(w, http.StatusMethodNotAllowed, fmt.Errorf("不支持 %s", r.Method))
		}
	}
}
