package config

import (
	"bufio"
	"fmt"
	"net"
	"net/url"
	"os"
	"strings"
)

// LoadDotEnv 读取项目根目录下的 .env；已存在的环境变量优先，不会被覆盖。
func LoadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		kv := strings.SplitN(line, "=", 2)
		if len(kv) != 2 {
			continue
		}
		key := strings.TrimSpace(kv[0])
		val := strings.TrimSpace(kv[1])
		val = strings.Trim(val, `"'`)
		if key != "" && os.Getenv(key) == "" {
			_ = os.Setenv(key, val)
		}
	}
}

func EnvOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

// DSN 支持两种配置：一条 DATABASE_URL，或标准的 PGHOST/PGPORT/... 变量。
func DSN() string {
	if v := os.Getenv("DATABASE_URL"); v != "" {
		return v
	}
	host := EnvOr("PGHOST", "localhost")
	port := EnvOr("PGPORT", "5432")
	user := EnvOr("PGUSER", "postgres")
	pass := os.Getenv("PGPASSWORD")
	dbname := EnvOr("PGDATABASE", "tennis_journal")
	sslmode := EnvOr("PGSSLMODE", "disable")

	u := &url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(user, pass),
		Host:     net.JoinHostPort(host, port),
		Path:     "/" + dbname,
		RawQuery: "sslmode=" + url.QueryEscape(sslmode),
	}
	return u.String()
}

func DSNSummary() string {
	u, err := url.Parse(DSN())
	if err != nil {
		return "(连接串格式有误)"
	}
	user := ""
	if u.User != nil {
		user = u.User.Username() + "@"
	}
	return fmt.Sprintf("postgres://%s%s%s", user, u.Host, u.Path)
}
