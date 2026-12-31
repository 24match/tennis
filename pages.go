package main

import (
	"context"
	"database/sql"
	_ "embed"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const pageSize = 20

// 先限定明细可见范围，再匹配搜索条件和关联记录。超级管理员的空家庭表示全部。
const visibleSQL = `WITH
 l AS NOT MATERIALIZED (SELECT * FROM lessons WHERE ($3 AND ($2='' OR family_id=$2)) OR (NOT $3 AND user_id=$1)),
 b AS NOT MATERIALIZED (SELECT * FROM bookings WHERE ($3 AND ($2='' OR family_id=$2)) OR (NOT $3 AND user_id=$1)),
 courts AS NOT MATERIALIZED (SELECT * FROM b x WHERE synced_from='' OR NOT EXISTS(SELECT 1 FROM b y WHERE y.id=x.synced_from)),
 r AS NOT MATERIALIZED (SELECT * FROM rackets WHERE ($3 AND ($2='' OR family_id=$2)) OR (NOT $3 AND user_id=$1)),
 h AS NOT MATERIALIZED (
 SELECT c.*, coalesce(nullif(u.display_name,''),u.username,f.name,'') AS owner_name
 FROM coach_hours c LEFT JOIN users u ON u.id=c.user_id LEFT JOIN families f ON f.id=c.family_id
 WHERE ($3 AND ($2='' OR c.family_id=$2))
 OR (NOT $3 AND (c.user_id=$1 OR ($2<>'' AND c.family_id=$2 AND (u.family_id=$2 OR u.role='super'))))
 ) `

func scopeArgs(sc scope) []any { return []any{sc.me.ID, sc.family, sc.me.Role == "super"} }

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

type recordPage struct {
	Page  int             `json:"page"`
	Total int             `json:"total"`
	Items json.RawMessage `json:"items"`
}

func readPage(ctx context.Context, db *sql.DB, sc scope, s pageSpec, page int) (recordPage, error) {
	args := append(scopeArgs(sc), s.args...)
	parts := strings.Fields(s.from)
	alias := parts[len(parts)-1]
	size := strconv.Itoa(pageSize)
	source := " FROM " + s.from + " WHERE " + s.filter
	// 同一语句保证计数、末页修正和结果来自同一快照。只有白名单中的 SQL 片段参与拼接。
	query := visibleSQL + `, totals AS (SELECT count(*) AS n` + source + `),
 bounds AS (SELECT n,least($` + strconv.Itoa(len(args)+1) + `::bigint,greatest(1,(n-1)/` + size + `+1)) AS p FROM totals),
 selected AS MATERIALIZED (SELECT *` + source + " ORDER BY " + s.order + ` LIMIT ` + size + ` OFFSET (SELECT (p-1)*` + size + ` FROM bounds))
 SELECT p,n,coalesce((SELECT json_agg(item) FROM (SELECT ` + s.fields + " FROM selected " + alias + " ORDER BY " + s.order + `) item),'[]') FROM bounds`
	var out recordPage
	var raw []byte
	err := db.QueryRowContext(ctx, query, append(args, page)...).Scan(&out.Page, &out.Total, &raw)
	out.Items = raw
	if err != nil || s.from != "h" {
		return out, err
	}
	var accounts []CoachHourAccount
	if err = json.Unmarshal(raw, &accounts); err != nil {
		return out, err
	}
	if len(accounts) > 0 {
		if err = fillUsage(ctx, db, accounts); err != nil {
			return out, err
		}
	}
	out.Items, err = json.Marshal(accounts)
	return out, err
}

// 只聚合当前页账户的课程消耗，同时兼容历史课程按用户和教练名匹配。
func fillUsage(ctx context.Context, db *sql.DB, accounts []CoachHourAccount) error {
	args := []any{}
	marks := []string{}
	for i, a := range accounts {
		args = append(args, a.ID)
		marks = append(marks, fmt.Sprintf("$%d", i+1))
	}
	rows, err := db.QueryContext(ctx, `SELECT c.id,sum(x.duration_min),count(*) FROM coach_hours c JOIN lessons x ON
 ((x.hours_account_id=c.id AND x.family_id=c.family_id) OR (x.hours_account_id='' AND x.user_id=c.user_id AND trim(x.coach)=trim(c.coach)))
 WHERE x.count_hours AND x.user_id<>'' AND x.kind NOT IN ('体验课','自主练习') AND c.id IN (`+strings.Join(marks, ",")+`) GROUP BY c.id`, args...)
	if err != nil {
		return err
	}
	defer rows.Close()
	for i, a := range accounts {
		accounts[i] = accountOf(a.CoachHour, a.DisplayName, 0, 0)
	}
	for rows.Next() {
		var id string
		var minutes, count int
		if err := rows.Scan(&id, &minutes, &count); err != nil {
			return err
		}
		for i, a := range accounts {
			if a.ID == id {
				accounts[i] = accountOf(a.CoachHour, a.DisplayName, minutes, count)
			}
		}
	}
	return rows.Err()
}

//go:embed dashboard.sql
var dashboardSQL string

func dashboard(ctx context.Context, db *sql.DB, sc scope, today string) (json.RawMessage, error) {
	var data []byte
	err := db.QueryRowContext(ctx, visibleSQL+dashboardSQL, append(scopeArgs(sc), today, sc.me.FamilyName)...).Scan(&data)
	return data, err
}

func pageHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" {
			writeErr(w, 405, fmt.Errorf("仅支持查询"))
			return
		}
		sc := scopeOf(r)
		ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
		defer cancel()
		q := r.URL.Query()
		resource := strings.TrimPrefix(r.URL.Path, "/api/pages/")
		var result any
		var err error
		switch resource {
		case "same-day":
			if _, e := time.Parse("2006-01-02", q.Get("date")); e != nil {
				writeErr(w, 400, fmt.Errorf("日期无效"))
				return
			}
			owner := sc.me.ID
			if sc.me.Role == "super" && q.Get("owner") != "" {
				owner = q.Get("owner")
			}
			var exists bool
			err = db.QueryRowContext(ctx, visibleSQL+`SELECT EXISTS(SELECT 1 FROM b WHERE play_date=$4::date AND status<>'cancelled' AND user_id=$5 AND id<>$6)
    OR EXISTS(SELECT 1 FROM l WHERE lesson_date=$4::date AND user_id=$5 AND id<>$7)`,
				append(scopeArgs(sc), q.Get("date"), owner, q.Get("booking"), q.Get("lesson"))...).Scan(&exists)
			result = map[string]bool{"exists": exists}
		case "dashboard":
			if _, e := time.Parse("2006-01-02", q.Get("today")); e != nil {
				writeErr(w, 400, fmt.Errorf("日期无效"))
				return
			}
			var data json.RawMessage
			data, err = dashboard(ctx, db, sc, q.Get("today"))
			result = map[string]any{"me": sc.me, "metrics": data}
		default:
			page, e := strconv.Atoi(q.Get("page"))
			if e != nil || page < 1 || page > 100000000 {
				writeErr(w, 400, fmt.Errorf("页码无效"))
				return
			}
			spec, e := listSpec(resource, q)
			if e != nil {
				writeErr(w, 400, e)
				return
			}
			result, err = readPage(ctx, db, sc, spec, page)
		}
		if err != nil {
			writeErr(w, 500, fmt.Errorf("读取列表失败：%w", err))
			return
		}
		writeJSON(w, 200, result)
	}
}
