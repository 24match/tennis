package session

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
	"strings"
	"time"

	"tennis-journal/internal/access"
	"tennis-journal/internal/booking"
	"tennis-journal/internal/lesson"
	"tennis-journal/internal/model"
)

// sessionInput 是合并录入弹窗的一次提交内容：
//   - booking 为空时不写场地记录；
//   - lesson 为空且 deleteLessonId 为空时只写场地记录（自主练习）；
//   - deleteLessonId 用于把原课程记录转换为场地记录（课程改自主练习）。
type sessionInput struct {
	Booking        *model.Booking `json:"booking"`
	Lesson         *model.Lesson  `json:"lesson"`
	DeleteLessonID string         `json:"deleteLessonId,omitempty"`
	// PartnerUserID 是下拉选中的同家庭同行成员 id；非空时同步场地记录到该成员名下
	PartnerUserID string `json:"partnerUserId,omitempty"`
}

type result struct {
	OK        bool   `json:"ok"`
	BookingID string `json:"bookingId"`
	LessonID  string `json:"lessonId"`
}

func save(ctx context.Context, db *sql.DB, sc access.Scope, in sessionInput) (result, int, error) {
	if in.Booking == nil && in.Lesson == nil && in.DeleteLessonID == "" {
		return result{}, http.StatusBadRequest, fmt.Errorf("缺少要保存的记录")
	}
	// 新建记录前超管必须先选定家庭；仅编辑或转换已有记录不在这个限制内。
	creating := (in.Booking != nil && in.Booking.ID == "") || (in.Lesson != nil && in.Lesson.ID == "")
	if creating && access.SuperNeedsFamily(sc) {
		return result{}, http.StatusBadRequest, fmt.Errorf("请先在上方选择一个家庭，再添加记录")
	}

	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return result{}, http.StatusInternalServerError, err
	}
	defer tx.Rollback()

	bookingID := ""
	if in.Booking != nil {
		b := *in.Booking
		if b.ID == "" {
			b.ID = model.NewID()
			b.SyncedFrom = ""
			b.FamilyID, b.UserID = "", ""
			access.TagOwner(sc, &b.FamilyID, &b.UserID)
		} else {
			fam, uid, found, err := access.RecordOwner(ctx, tx, "bookings", b.ID)
			if err != nil {
				return result{}, http.StatusInternalServerError, err
			}
			if !found {
				return result{}, http.StatusNotFound, fmt.Errorf("场地记录不存在")
			}
			if !access.CanModify(sc, fam, uid) {
				return result{}, http.StatusForbidden, fmt.Errorf("只能修改自己的记录")
			}
			b.FamilyID, b.UserID = fam, uid
			if err := tx.QueryRowContext(ctx, `SELECT synced_from FROM bookings WHERE id=$1`, b.ID).Scan(&b.SyncedFrom); err != nil {
				return result{}, http.StatusInternalServerError, err
			}
		}
		if b.CreatedAt == "" {
			b.CreatedAt = time.Now().UTC().Format(time.RFC3339)
		}
		if b.Status == "" {
			b.Status = "done"
		}
		if strings.TrimSpace(b.Name) == "" {
			return result{}, http.StatusBadRequest, fmt.Errorf("请填写场地名称")
		}
		// 原始记录记住选中的同行家人；同步副本不记录，避免链式共享
		if b.SyncedFrom == "" {
			b.PartnerUserID = in.PartnerUserID
		} else {
			b.PartnerUserID = ""
		}
		if err := booking.Upsert(ctx, tx, b); err != nil {
			return result{}, http.StatusInternalServerError, err
		}
		if status, err := booking.SyncPartner(ctx, tx, sc, b, in.PartnerUserID); err != nil {
			return result{}, status, err
		}
		bookingID = b.ID
	}

	lessonID := ""
	if in.Lesson != nil {
		l := *in.Lesson
		if l.ID == "" {
			l.ID = model.NewID()
			l.FamilyID, l.UserID = "", ""
			access.TagOwner(sc, &l.FamilyID, &l.UserID)
			if l.CreatedAt == "" {
				l.CreatedAt = time.Now().UTC().Format(time.RFC3339)
			}
			if l.Skills == nil {
				l.Skills = []model.LessonSkill{}
			}
		} else {
			fam, uid, found, err := access.RecordOwner(ctx, tx, "lessons", l.ID)
			if err != nil {
				return result{}, http.StatusInternalServerError, err
			}
			if !found {
				return result{}, http.StatusNotFound, fmt.Errorf("课程不存在")
			}
			if !access.CanModify(sc, fam, uid) {
				return result{}, http.StatusForbidden, fmt.Errorf("只能修改自己的记录")
			}
			l.FamilyID, l.UserID = fam, uid
		}
		l.Cost = 0
		if bookingID != "" {
			l.BookingID = bookingID
		}
		if status, err := lesson.SaveTx(ctx, tx, &l); err != nil {
			return result{}, status, err
		}
		lessonID = l.ID
	} else if in.DeleteLessonID != "" {
		fam, uid, found, err := access.RecordOwner(ctx, tx, "lessons", in.DeleteLessonID)
		if err != nil {
			return result{}, http.StatusInternalServerError, err
		}
		if !found {
			return result{}, http.StatusNotFound, fmt.Errorf("课程不存在")
		}
		if !access.CanModify(sc, fam, uid) {
			return result{}, http.StatusForbidden, fmt.Errorf("只能删除自己的记录")
		}
		if _, err := tx.ExecContext(ctx,
			`DELETE FROM lessons WHERE id=$1 AND family_id=$2 AND user_id=$3`,
			in.DeleteLessonID, fam, uid); err != nil {
			return result{}, http.StatusInternalServerError, err
		}
	}

	if err := tx.Commit(); err != nil {
		return result{}, http.StatusInternalServerError, err
	}

	return result{OK: true, BookingID: bookingID, LessonID: lessonID}, http.StatusOK, nil
}
