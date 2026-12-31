package query

import (
	"fmt"
	"net/url"
	"strings"
)

const pageSize = 20

// 日期和字段名与备份格式一致。仅对当前页的课程读取动作明细。
const lessonFields = `l.id, lesson_date::text AS date, start_time AS time, kind,coach,duration_min AS duration,cost,
booking_id AS "bookingId",mood,notes,next_focus AS "nextFocus",created_at AS "createdAt",
family_id AS "familyId", user_id AS "userId",count_hours AS "countHours",hours_account_id AS "hoursAccountId",
coalesce((SELECT json_agg(json_build_object('skillId',skill_id,'name',skill_name,'level',level,'note',note) ORDER BY row_order)
 FROM lesson_skills WHERE lesson_id=l.id),'[]') AS skills`

const bookingFields = `b.id,play_date::text AS date,name,court_type AS type,surface,city,address,map_url AS "mapUrl",
time_slot AS "timeSlot",duration_min AS duration,cost,status,partners,notes,created_at AS "createdAt",
family_id AS "familyId",user_id AS "userId",synced_from AS "syncedFrom",partner_user_id AS "partnerUserId"`

type pageSpec struct {
	from, filter, order, fields string
	args                        []any
}

func listSpec(resource string, q url.Values) (pageSpec, error) {
	term := strings.TrimSpace(q.Get("q"))
	if len(term) > 1024 {
		return pageSpec{}, fmt.Errorf("关键词过长")
	}
	switch resource {
	case "bookings":
		kind, link := q.Get("type"), q.Get("link")
		if kind == "" {
			kind = "all"
		}
		if link == "" {
			link = "all"
		}
		if link != "all" && link != "lesson" && link != "practice" {
			return pageSpec{}, fmt.Errorf("未知课程筛选条件")
		}
		return pageSpec{"courts b", `($4='' OR strpos(lower(concat_ws(' ',name,city,address,partners,notes,surface)),lower($4))>0)
    AND ($5='all' OR court_type=$5)
    AND ($6='all' OR ($6='lesson')=EXISTS(SELECT 1 FROM l WHERE booking_id=b.id))`,
			"play_date DESC,time_slot DESC,created_at DESC,id DESC", bookingFields + `,
    (SELECT count(*) FROM l WHERE booking_id=b.id) AS "lessonCount",
    (SELECT row_to_json(linked) FROM (SELECT ` + lessonFields + ` FROM l WHERE booking_id=b.id ORDER BY lesson_date DESC,created_at DESC,id DESC LIMIT 1) linked) AS lesson`,
			[]any{term, kind, link}}, nil
	case "lessons":
		return pageSpec{"l", `($4='' OR strpos(lower(concat_ws(' ',lesson_date,kind,coach,notes,next_focus)),lower($4))>0 OR
    EXISTS(SELECT 1 FROM lesson_skills s WHERE s.lesson_id=l.id AND strpos(lower(s.skill_name||' '||s.note),lower($4))>0))`,
			"lesson_date DESC,start_time DESC,created_at DESC,id DESC", lessonFields + `,
    (SELECT row_to_json(linked) FROM (SELECT ` + bookingFields + ` FROM b WHERE b.id=l.booking_id) linked) AS booking`, []any{term}}, nil
	case "rackets":
		// 品牌别名由前端词典给出，仅用于精确匹配品牌列。
		aliases := q["brand"]
		if len(aliases) > 32 {
			return pageSpec{}, fmt.Errorf("品牌条件过多")
		}
		return pageSpec{"r", `($4='' OR strpos(lower(concat_ws(' ',coalesce(nullif(category,''),'网球拍'),brand,model,shop,notes,strings)),lower($4))>0
    OR lower(trim(brand))=ANY(string_to_array($5,chr(31))))`,
			"buy_date DESC,created_at DESC,id DESC", `id,buy_date::text AS "buyDate",brand,model,cost,shop,strings,notes,created_at AS "createdAt",family_id AS "familyId",user_id AS "userId",category`,
			[]any{term, strings.Join(aliases, "\x1f")}}, nil
	case "skills":
		return pageSpec{"skills s", `($4='' OR strpos(lower(name),lower($4))>0 OR strpos(lower(note),lower($4))>0)`,
			"category,sort_order,name,id", `id,name,category,target_level AS target,note,sort_order AS "order",
    (SELECT coalesce(json_agg(json_build_object('date',lesson_date,'level',level) ORDER BY lesson_date,start_time,l.id,row_order),'[]')
     FROM l JOIN lesson_skills ls ON ls.lesson_id=l.id WHERE ls.skill_id=s.id OR (ls.skill_id='' AND ls.skill_name=s.name)) AS history`, []any{term}}, nil
	case "hours":
		return pageSpec{"h", "true", "(user_id=$1) DESC,coach,id", `id,user_id AS "userId",family_id AS "familyId",coach,owner_name AS "displayName",total_hours AS "totalHours",
    CASE WHEN $3 OR user_id=$1 THEN total_cost ELSE 0 END AS "totalCost",
    CASE WHEN $3 OR user_id=$1 THEN note ELSE '' END AS note,
    CASE WHEN $3 OR user_id=$1 THEN updated_at::text ELSE '' END AS revision,
    CASE WHEN $3 OR user_id=$1 THEN coalesce(recharges,CASE WHEN total_cost>0 THEN jsonb_build_array(jsonb_build_object('at','','amount',total_cost)) ELSE '[]' END) ELSE '[]' END AS recharges`, nil}, nil
	}
	return pageSpec{}, fmt.Errorf("未知列表")
}
