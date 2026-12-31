package query

import (
	"context"
	"database/sql"
	"encoding/json"
	"strconv"
	"strings"

	"tennis-journal/internal/access"
	"tennis-journal/internal/hours"
	"tennis-journal/internal/model"
)

type recordPage struct {
	Page  int             `json:"page"`
	Total int             `json:"total"`
	Items json.RawMessage `json:"items"`
}

func readPage(ctx context.Context, db *sql.DB, sc access.Scope, s pageSpec, page int) (recordPage, error) {
	args := append(access.ScopeArgs(sc), s.args...)
	parts := strings.Fields(s.from)
	alias := parts[len(parts)-1]
	size := strconv.Itoa(pageSize)
	source := " FROM " + s.from + " WHERE " + s.filter
	// 同一语句保证计数、末页修正和结果来自同一快照。只有白名单中的 SQL 片段参与拼接。
	query := access.VisibleSQL + `, totals AS (SELECT count(*) AS n` + source + `),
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
	var accounts []model.CoachHourAccount
	if err = json.Unmarshal(raw, &accounts); err != nil {
		return out, err
	}
	if len(accounts) > 0 {
		if err = hours.FillUsage(ctx, db, accounts); err != nil {
			return out, err
		}
	}
	out.Items, err = json.Marshal(accounts)
	return out, err
}
