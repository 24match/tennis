package dashboard

import (
	"context"
	"database/sql"
	_ "embed"
	"encoding/json"

	"tennis-journal/internal/access"
)

//go:embed dashboard.sql
var dashboardSQL string

func Read(ctx context.Context, db *sql.DB, sc access.Scope, today string) (json.RawMessage, error) {
	var data []byte
	err := db.QueryRowContext(ctx, access.VisibleSQL+dashboardSQL, append(access.ScopeArgs(sc), today, sc.Me.FamilyName)...).Scan(&data)
	return data, err
}
