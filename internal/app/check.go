package app

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"time"

	"tennis-journal/internal/config"
	"tennis-journal/internal/database"
)

func RunPing(db *sql.DB) {
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	var version, dbname, dbuser string
	if err := db.QueryRowContext(ctx, `SELECT version(), current_database(), current_user`).
		Scan(&version, &dbname, &dbuser); err != nil {
		log.Fatalf("查询失败：%v", err)
	}
	fmt.Println("网球课记 · 只读连接测试")
	fmt.Println("  连接地址 :", config.DSNSummary())
	fmt.Println("  数据库   :", database.ShortVersion(version))
	fmt.Printf("  当前库   : %s    当前用户 : %s\n", dbname, dbuser)
	fmt.Println("  结果     : OK（未建表、未写入任何数据）")
}

func RunCheck(db *sql.DB, appVersion string) {
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	var version string
	if err := db.QueryRowContext(ctx, `SELECT version()`).Scan(&version); err != nil {
		log.Fatalf("数据库查询失败：%v", err)
	}
	counts, err := database.TableCounts(ctx, db)
	if err != nil {
		log.Fatalf("读取表行数失败：%v", err)
	}
	fmt.Println("网球课记 · 数据库自检")
	fmt.Println("  版本号   :", appVersion)
	fmt.Println("  连接地址 :", config.DSNSummary())
	fmt.Println("  数据库   :", database.ShortVersion(version))
	fmt.Println("  表结构   : families / users / sessions / skills / lessons / lesson_skills / bookings / rackets 已就绪")
	fmt.Printf("  现有记录 : 家庭 %d · 用户 %d · 课程 %d · 场地 %d · 装备 %d · 大类 %d\n",
		counts["families"], counts["users"], counts["lessons"], counts["bookings"], counts["rackets"], counts["skills"])
	fmt.Println("  结果     : OK，可以执行 go run . 启动服务")
}
