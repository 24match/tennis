# 网球课记 · NAS Docker 部署说明

容器只跑一个 Go 服务；页面与建表语句已嵌入二进制。数据仍在 NAS 的 PostgreSQL 上，容器删掉重建不会丢记录。

## 0. 当前部署状态（已上线）

| 项 | 值 |
|---|---|
| 部署方式 | 极空间 Docker「Compose 项目」（用官方 alpine + 预编译二进制，NAS 上不做 build） |
| 项目名 / 容器名 | `tennis-journal` |
| NAS 目录 | `/sata11/my/data/docker/tennis-journal` |
| 端口 | `8888` -> 容器内 `8080` |
| 重启策略 | 除非手动停止，始终重启 |
| 访问地址 | http://192.168.1.121:8888 |
| 数据库 | NAS 上的 `pg-rag18` 容器（PostgreSQL 18.6），库 `tennis_journal` |

## 1. 上传文件

`deploy/` 目录保持相对位置：

```
deploy/
├── docker-compose.yml
├── start.sh
├── env.sample               ← 复制成 .env 并填口令
├── .env
└── bin/
    ├── tennis-journal-linux-amd64
    └── tennis-journal-linux-arm64
```

放到 NAS 的 Docker 目录，例如 `/docker/tennis-journal/`。

同目录已经给了 `env.sample`，复制成 `.env` 再把口令补上即可。`.env` 里键名固定为 `PGHOST`、`PGPORT`、`PGUSER`、`PGPASSWORD`、`PGDATABASE`、`PGSSLMODE`、`PORT`；
其中 `PGHOST` 填 `192.168.1.121`、`PGPORT` 填 `5432`、`PGUSER` 填 `mtc8n24`、`PGDATABASE` 填 `tennis_journal`、`PGSSLMODE` 填 `disable`、`PORT` 填 `8080`，`PGPASSWORD` 填 NAS 上那个数据库账号的口令。

## 1.1 前置确认

| 项目 | 状态 |
|---|---|
| NAS 地址 | 192.168.1.121 |
| PostgreSQL | 已在 NAS 运行，库 tennis_journal 已建好，建表由服务启动时自动完成 |
| Web 管理端口 | 5055 可访问 |
| SMB 共享 | 445 可访问，用来传文件 |
| SSH | 22 关闭，所以走「界面上传 + Docker 应用」这条路 |

另外，NAS 上的 PostgreSQL 要允许来自容器的连接。若容器日志里出现认证失败或连接被拒，去 `pg_hba.conf` 放行 `192.168.1.0/24` 与 `172.16.0.0/12`（容器走桥接网络时源地址在这段里），再重载配置。

## 2. 极空间 Docker 界面（不需要 build）

1. 镜像页拉取 `alpine:3.20`。
2. 新增容器，按下表填：

| 项 | 值 |
|---|---|
| 镜像 | alpine:3.20 |
| 容器名 | tennis-journal |
| 端口映射 | 8888 -> 8080 |
| 挂载 | /docker/tennis-journal/bin -> /opt/bin（只读） |
| 挂载 | /docker/tennis-journal/start.sh -> /opt/start.sh（只读） |
| 命令 | sh /opt/start.sh |
| 环境变量 | PGHOST、PGPORT、PGUSER、PGPASSWORD、PGDATABASE、PGSSLMODE、PORT |
| 重启策略 | 除非手动停止，始终重启 |

3. 打开 http://192.168.1.121:8888

## 3. SSH + Compose

```bash
cd /docker/tennis-journal
docker compose up -d --build
```

## 4. 验证

```bash
curl http://192.168.1.121:8888/api/health
```

正常的返回里 `status` 为 `ok`，`database` 显示 PostgreSQL 18.6 (Debian)，`counts` 是各表行数。
页面地址：`http://192.168.1.121:8888`，包含总览、课程、技术大类、订场、球拍与花费、数据六个页签。

## 5. 常见问题

| 现象 | 处理 |
|---|---|
| 日志提示不支持的 CPU 架构 | NAS 既非 x86_64 也非 arm64，把型号告诉我，我重新编译 |
| 日志提示认证失败 | 数据库没放行容器所在网段，见 1.1 节 |
| 页面能开但一直连不上数据库 | 容器到 `192.168.1.121:5432` 不通，检查容器网络模式与端口映射 |
| 8888 被占用 | 端口映射改成 `18888:8080`，容器内 PORT 保持 8080 |
| 想换对外端口 | 同时改容器内 PORT 与端口映射，两者要一致 |

## 6. 数据与备份

- 记录全在 PostgreSQL 里，容器可以随意重建、升级
- 备份用页面「数据与连接 → 导出 JSON」（仅超级管理员可见），或在 NAS 上执行 `pg_dump tennis_journal`
- 升级：替换 `bin/` 里的二进制后重启容器；走 Dockerfile 的方式则重新 `docker compose up -d --build`

## 7. 账号角色

| 角色 | 是否属于家庭 | 页面可见范围 |
|---|---|---|
| 超级管理员 | 不属于任何家庭（`users.family_id` 为 NULL） | 全部家庭明细 + 「数据与连接」（家庭/成员管理、导入导出、清空） |
| 家庭成员 | 属于某一个家庭 | 自己的记录 + 家庭合计；看不到「数据与连接」页签 |

**升级到本版本时注意**：早期版本的 `users.family_id` 是 NOT NULL，服务启动会自动执行 `ALTER TABLE ... DROP NOT NULL`，无需手工改表；老超级管理员账号需要把 `family_id` 置空（或迁移到普通成员账号）。
