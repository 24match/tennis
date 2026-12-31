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
| 实际运行架构 | linux/amd64（arm64 二进制备用） |
| 数据库 | NAS 上的 `pg-rag18` 容器（PostgreSQL 18.6），库 `tennis_journal` |
| 应用版本 | `v2026.12.31.2`（前端已 React 19 + TypeScript + Material UI 9） |

### 本次发布（v2026.12.31.2）

- 新增桌面版超级管理员控制台，支持家庭统计、成员搜索、课程与学时查询和分范围数据维护，修复同行同步场地在管理端月度花费中重复计费。

### 历史发布（v2026.12.31.1）

- 场地、课程、装备、动作及学时列表采用服务端分页，每页 20 条。新增同日记录提醒、品牌选择和账号菜单，优化图标和表单说明。

### 历史发布（v2026.12.30.3）

课程与场地合并录入、同行同步、超管重置成员密码及网站图标。

### 历史发布（v2026.12.30.2）

- 手机导航改用左侧抽屉，完整展示可访问页面；统一使用本地 Feather 图标，区分删除与关闭操作，改善窄屏排版。

### 历史发布（v2026.12.30.1）

- 新增赠送学时和家庭共享扣减，支持按周、按月查看打球日历，更新页头周历和充值记录排版，修复备份恢复后的成员归属。

### 历史发布（v2026.12.28.2）

- 内嵌 Roboto、Noto Sans SC 和 Noto Serif SC 字体及许可证，浏览器从应用本身加载字体。
- 统一金额、时长和图表的数字排版，优化手机端页头与统计卡片。

### 历史发布（v2026.12.28.1）

- 场地记录支持免费场，总览按月展示打球时长、次数、天数和免费场次。
- 装备花费支持球拍、球鞋、服装等类别，原球拍记录自动归为网球拍。
- 学时账户逐笔登记充值日期、金额和学时，自动汇总。旧账户的历史金额需补填日期后才会出现在月度图表中。
- 总览支持按年份或日期区间筛选打球统计和每月花费。
- 启动时自动补充装备类别和充值明细字段，保留旧记录。

### 历史发布（2026-12-26）

- 学时账户新增累计充值金额，充值金额纳入总花费统计
- 课程费用栏位移除，课程教练改为从学时账户下拉选择，并按教练账户扣减学时
- 新增本地演示账号和界面截图，便于验收页面与统计口径
### 历史发布（2026-12-15）

前端从原生 HTML/CSS/JS 工程化为 React 19 + TypeScript + Vite 工程，并引入 Material UI 9 品牌主题：

- 页面与交互全部 React 组件化；原有的草地绿 / 羊皮纸 / 金线视觉与 7 个页签、8 个表单弹窗保持不变
- 弹窗改为 MUI Dialog + 自定义入场/退场过渡；提示改为 Snackbar + Alert（成功/失败有语义色）；页签切换加淡入过渡
- 二进制体积：amd64 7.72 MB、arm64 7.34 MB（`go:embed` 已内嵌 `web/dist`）
- 发布记录：12-15 多次上线——先 React+MUI 工程化版（v2026.12.15.2），随后修复下拉标签重叠、9 处删除确认改 MUI 弹窗、图标按钮加 Tooltip（v2026.12.15.3）；接着完成优先替换（LinearProgress/Autocomplete/Divider）、订场弹窗提示重叠修复、提交按钮 loading 与防重复点击、散落 badge/tag/chip 统一为 MUI Chip（v2026.12.15.4）；均上传双架构二进制并重启容器，health 与资源 hash 核对通过

升级步骤见第 6 节：**只需替换 `bin/` 里的两个二进制并重启容器**，数据库与 `.env` 都不用动。前端产物已打进二进制，不需要在 NAS 上传 `web/dist`。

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

正常的返回里 `status` 为 `ok`，`database` 显示 PostgreSQL 18.6 (Debian)，`counts` 是各表行数，`app_version` 为当前版本。
页面地址：`http://192.168.1.121:8888`，包含总览、课程手记、动作进度、场地记录、装备花费、学时账户、数据与连接共七个页签（「数据与连接」仅超级管理员可见）。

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
- 备份用控制台「数据维护 → 导出 JSON」（仅超级管理员可见），或在 NAS 上执行 `pg_dump tennis_journal`
- 升级：替换 `bin/` 里的两个二进制后重启容器（前端已打进二进制，不用传 `web/dist`）；走 Dockerfile 的方式则重新 `docker compose up -d --build`
- 升级后确认：`curl http://192.168.1.121:8888/api/health` 的 `app_version` 与控制台「系统状态」或家庭课记页脚的版本号一致

## 7. 账号角色

| 角色 | 是否属于家庭 | 页面可见范围 |
|---|---|---|
| 超级管理员 | 不属于任何家庭（`users.family_id` 为 NULL） | 桌面管理控制台、全部或指定家庭明细、家庭与成员管理、数据维护和系统状态 |
| 家庭成员 | 属于某一个家庭 | 自己的记录 + 家庭合计；无管理控制台权限 |

**升级到本版本时注意**：早期版本的 `users.family_id` 是 NOT NULL，服务启动会自动执行 `ALTER TABLE ... DROP NOT NULL`，无需手工改表；老超级管理员账号需要把 `family_id` 置空（或迁移到普通成员账号）。
