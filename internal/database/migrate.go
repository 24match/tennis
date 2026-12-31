package database

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
)

// splitSQL 去掉整行注释后按分号拆句，逐条执行，避免驱动对多语句的差异。
func splitSQL(s string) []string {
	var kept []string
	for _, line := range strings.Split(s, "\n") {
		t := strings.TrimSpace(line)
		if t == "" || strings.HasPrefix(t, "--") {
			continue
		}
		kept = append(kept, line)
	}
	var out []string
	for _, stmt := range strings.Split(strings.Join(kept, "\n"), ";") {
		if strings.TrimSpace(stmt) != "" {
			out = append(out, stmt)
		}
	}
	return out
}

func Migrate(ctx context.Context, db *sql.DB, schemaSQL string) error {
	for _, stmt := range splitSQL(schemaSQL) {
		if _, err := db.ExecContext(ctx, stmt); err != nil {
			return fmt.Errorf("建表失败：%w\nSQL: %s", err, strings.TrimSpace(stmt))
		}
	}
	return nil
}
