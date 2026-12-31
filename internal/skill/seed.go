package skill

import (
	"context"
	"database/sql"
	"fmt"

	"tennis-journal/internal/model"
)

// defaultSkillSeeds 是首次启动时写入数据库的技术大类。
// 只在 skills 表为空时写入，之后完全由用户在页面上维护。
var defaultSkillSeeds = [][2]string{
	{"技术大类", "握拍与准备"},
	{"技术大类", "正手"},
	{"技术大类", "反手"},
	{"技术大类", "发球"},
	{"技术大类", "接发球"},
	{"技术大类", "网前"},
	{"技术大类", "步伐与移动"},
	{"技术大类", "战术"},
}

func Seed(ctx context.Context, db *sql.DB) error {
	var n int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM skills`).Scan(&n); err != nil {
		return err
	}
	if n > 0 {
		return nil
	}
	for i, s := range defaultSkillSeeds {
		if err := Upsert(ctx, db, model.Skill{
			ID:       fmt.Sprintf("sk%d", i+1),
			Name:     s[1],
			Category: s[0],
			Target:   5,
			Order:    i,
		}); err != nil {
			return err
		}
	}
	return nil
}
