# 网球课记 · The Grass Court Notebook

记录网球课程、技术要点、订场与球拍花费的个人小系统。单个 Go 二进制自带前端与建表语句，数据存在 PostgreSQL 里。

## 功能

- 课程记录：日期、教练、时长、花费、技术大类
- 技术大类：正手 / 反手 / 发球 / 截击 / 步伐等，可挂到课程上
- 订场记录：场地、时段、球场类型、费用
- 球拍与花费：球拍信息与购买日期
- 数据页：汇总统计、JSON 导出
- 多用户与家庭：注册初始化后可建家庭成员与账号，登录后各自看自己的数据

## 技术栈

| 层 | 选型 |
|---|---|
| 后端 | Go 1.20+，标准库 `net/http` |
| 数据库 | PostgreSQL（`github.com/lib/pq`），建表语句内嵌 |
| 前端 | 原生 HTML / CSS / JS，通过 `go:embed` 打进二进制 |
| 部署 | Docker（官方 `alpine` + 预编译二进制，NAS 上无需 build） |

## 目录结构

```
.
├── main.go            # 入口：路由、启动、-check/-ping 自检
├── auth.go            # 家庭 / 用户 / 会话与登录
├── db.go              # 连接串、建表、技术大类种子数据
├── handlers.go        # 业务接口
├── models.go          # 数据结构
├── schema.sql         # 建表与幂等迁移（go:embed）
├── web/               # 前端页面（go:embed）
├── Dockerfile         # 多阶段构建（需要在本机构建镜像时用）
└── deploy/            # NAS 部署包：alpine + 预编译二进制，无需 build
```

## 本地运行

```bash
# 复制配置模板，填上数据库地址与账号
cp .env.example .env

go run . -ping    # 只读连接测试
go run . -check   # 连通性 + 自动建表自检
go run .          # 启动服务，默认 http://localhost:8080
```

配置项（`PG*` 为标准 libpq 变量，也可只写一条 `DATABASE_URL`）：

| 变量 | 说明 |
|---|---|
| `PGHOST` / `PGPORT` | 数据库地址与端口 |
| `PGUSER` / `PGPASSWORD` | 数据库账号 |
| `PGDATABASE` | 库名，默认 `tennis_journal` |
| `PGSSLMODE` | 默认 `disable` |
| `PORT` | 服务端口，默认 `8080` |

首次访问会引导初始化：创建家庭、管理员账号，再把初始化前录入的记录归到管理员名下。

## 部署到 NAS（极空间 Docker）

`deploy/` 是免构建部署包，容器只跑官方 `alpine`，二进制约 7 MB，启动脚本会按架构挑选并补执行位。

```bash
cd deploy
cp env.sample .env       # 填数据库口令
docker compose up -d     # 或 NAS 的 Docker「Compose 项目」直接导入
```

细节见 [deploy/README.md](deploy/README.md)。

## 数据安全

- `.env` 已在 `.gitignore` 中，数据库口令不随代码提交
- 记录全部存在 PostgreSQL，容器删除重建不丢数据
- 备份：页面「数据与连接 → 导出 JSON」，或 `pg_dump tennis_journal`
