package database

import (
	"context"
	"database/sql"
	"strings"
)

func ShortVersion(v string) string {
	if i := strings.Index(v, " on "); i > 0 {
		return v[:i]
	}
	if len(v) > 60 {
		return v[:60]
	}
	return v
}

func TableCounts(ctx context.Context, db *sql.DB) (map[string]int, error) {
	counts := map[string]int{}
	for _, t := range []string{"lessons", "bookings", "rackets", "coach_hours", "skills", "users", "families"} {
		var n int
		if err := db.QueryRowContext(ctx, `SELECT count(*) FROM `+t).Scan(&n); err != nil {
			return nil, err
		}
		counts[t] = n
	}
	return counts, nil
}
