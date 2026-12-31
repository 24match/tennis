# 网球课记 · The Grass Court Notebook

记录网球课程、技术要点、场地与装备花费的个人小系统。单个 Go 二进制自带前端与建表语句，数据存在 PostgreSQL 里。

## 功能

- 合并录入：课程与场地共用一个弹窗，从「课程手记」进入默认「私教课」，从「场地记录」进入默认「自主练习」。费用统一在学时账户充值处记录
- 课程信息只在「私教课」「团课」下录入（教练、计入报班学时、技术大类打分与课堂小结），保存时同时写入一条场地记录并自动关联；「自主练习」「体验课」「比赛」只写入场地记录，不进入课程手记
- 技术大类：正手 / 反手 / 发球 / 截击 / 步伐等，可挂到课程上
- 场地记录：支持免费场。场地只录入名称、类型、材质、时段、时长、费用、状态与同行，不再录入城市 / 详细地址 / 球场定位链接（历史记录的这些字段照常展示）。「同行 / 约球对象」支持下拉选择同家庭成员，也支持直接输入其他同行人；选中同家庭成员时，本场场地信息会自动同步一份到该家人的场地记录中（原记录删除或同行变更时同步副本随之清除，家庭合计不重复统计）。总览按月统计已完成的打球时长、次数、天数和免费场次：上课也算打过球，没有关联场地记录的课程按课程日期和时长计入，已关联场地记录的课程不重复统计，同日多场只计一天。
- 装备花费：按类别记录球拍、球鞋、服装等购买明细。总览按月汇总场地、装备和学时充值，支持按日期范围筛选。学时账户逐笔记录充值日期、金额和购买学时，历史金额补录日期后计入相应月份。
- 学时账户：一个教练一个账户，记录购买的总学时（小时）与累计充值金额；记课时按该教练名下的课程时长自动扣减，实时显示剩余学时与估算可上节数，充值金额计入总花费
- 数据页：汇总统计、JSON 导出（仅超级管理员可见）
- 多用户与家庭：超级管理员建家庭、加成员；成员只看自己的记录与家庭合计

## 角色

| 角色 | 是否属于家庭 | 能看到什么 | 能做什么 |
|---|---|---|---|
| 超级管理员 `super` | 不属于任何家庭 | 全部家庭的明细，或下拉里指定的某一家庭 | 管理家庭与成员、导入/导出/清空数据、查看「数据与连接」 |
| 家庭成员 `member` | 属于一个家庭 | 自己的全部记录 + 所在家庭的合计（看不到家人的明细） | 增删改自己的课程/场地/装备、改自己的密码 |

「数据与连接」页签只对超级管理员渲染，普通成员既看不到入口，直接改地址栏 hash 也会回落到总览；后端 `/api/state` 的整包写入（导入/清空）同样只对超级管理员开放。

超级管理员在「数据与连接 → 家庭与成员 → 查看成员」里可重置任意成员的密码，重置后统一为 `123456`，该成员在其他设备上的登录会话同时失效。

## 技术栈

| 层 | 选型 |
|---|---|
| 后端 | Go 1.20+，标准库 `net/http` |
| 数据库 | PostgreSQL（`github.com/lib/pq`），建表语句内嵌 |
| 前端 | React 19 + TypeScript + Vite 7（`frontend/`），组件与样式基于 **Material UI 9**（自定义品牌主题），状态用 Zustand |
| 构建 | `vite build` 产物输出到 `web/dist/`，由 `go:embed` 打进二进制（vendor-react / vendor-mui / 业务代码分包） |
| 部署 | Docker（多阶段构建：node 构建前端 → golang 构建二进制 → alpine 运行） |

## 目录结构

```
.
├── main.go            # 入口：路由、启动、-check/-ping 自检
├── auth.go            # 家庭 / 用户 / 会话与登录
├── db.go              # 连接串、建表、技术大类种子数据
├── handlers.go        # 业务接口
├── models.go          # 数据结构
├── schema.sql         # 建表与幂等迁移（go:embed）
├── Makefile           # install / web / build / run / dev / check / docker
├── frontend/          # 前端工程（React + TS + Vite）
│   ├── src/
│   │   ├── api/       # 接口客户端（超时、401 统一处理）
│   │   ├── components/# 布局与 UI 原子组件（Dialog 弹窗 / Snackbar 提示 / Panel / 表单控件…）
│   │   ├── forms/     # 8 个业务表单弹窗
│   │   ├── hooks/     # hash 路由、派生数据（掌握度、花费汇总）
│   │   ├── store/     # Zustand 全局状态
│   │   ├── styles/    # 页面级布局与卡片样式（品牌视觉部分，CSS 变量）
│   │   ├── theme/     # MUI 主题：品牌令牌、组件覆盖、弹窗/提示过渡
│   │   ├── types.ts   # 与 Go models.go 一一对应的类型
│   │   └── views/     # 7 个页面视图
│   └── vite.config.ts # 构建输出到 ../web/dist，dev 代理 /api → :8080
├── web/               # 前端产物（go:embed）
│   ├── dist/          #   Vite 构建产物 ← 实际提供服务的页面
│   └── index.html     #   迁移前的原生页面（未构建前端时的兜底）
├── Dockerfile         # 多阶段构建（node → golang → alpine）
└── deploy/            # NAS 部署包：alpine + 预编译二进制，无需 build
```

## 前端开发

前端是独立的 Vite 工程，日常开发走 dev server + 代理，不需要每次都重新打包 Go。

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173，/api 代理到本机 8080 的 Go 服务
```

改完前端后重新构建产物（Go 服务会把 `web/dist` 打进二进制）：

```bash
make web         # 等价于 cd frontend && npm run build
make build       # 构建前端 + 编译 Go 二进制
make run         # 构建前端后启动服务（:8080）
make dev         # 同时起 vite dev server（:5173）和 Go 服务（:8080）
make check       # 前端类型检查 + go vet
```

约定：

- 页面路由用 hash（`#lessons`），与旧版一致，Go 侧不需要额外的 SPA 回退规则
- 后端接口与字段名没有变化，前端只是换了实现方式，老书签与接口调用都不受影响
- `web/index.html`、`web/app.js`、`web/styles.css` 是迁移前的原生版本，保留作为「还没跑过前端构建」时的兜底；正常运行时提供的是 `web/dist` 里的 React 页面

## 本地字体

正文采用 Roboto 和 Noto Sans SC，标题采用 Noto Serif SC。字体在 `frontend/src/styles/fonts.css` 中从 Fontsource 包引入，Vite 将 WOFF2 文件与 `frontend/public/font-licenses/` 下的许可证一起打包到 Go 服务。运行时不依赖外部字体服务。生僻字由设备字体补齐，更新字体依赖时请同步检查许可证。

## 主题与组件（MUI 9）

品牌视觉（草地绿 / 羊皮纸 / 金线、衬线标题）统一收在 `frontend/src/theme/`：

- `tokens.ts`：设计令牌（颜色、字体、缓动），`app.css` 的 `:root` 与它保持同一组取值
- `index.ts`：`createTheme` —— palette / typography / shape 走品牌值，`components` 里逐个覆盖
  MUI 组件的外观（Button、IconButton、TextField、Select、Dialog、Snackbar、Alert、
  Tabs、ToggleButton、LinearProgress、Tooltip、Menu 等）
- `transitions.tsx`：弹窗与提示的入场/退场过渡（淡入 + 轻微位移 + 微缩放，`cubic-bezier(.22,1,.36,1)`；
  入场略慢、退场略快），通过 Dialog / Snackbar 的 `slots.transition` 注入

使用边界：

| 用 MUI | 保留自写样式（`styles/app.css`） |
|---|---|
| 全部交互与反馈：按钮、图标按钮、表单控件、下拉、弹窗、提示、页签、分段筛选、进度条 | 页面级排版与品牌装饰：Hero、球场纹样、各类卡片（课程 / 场地 / 装备 / 学时）、面板、统计格、家庭列表 |

新增交互组件时直接用 MUI 的 `Button / TextField / Select / Dialog / Snackbar…`，
颜色字号由主题决定，不要另写一套按钮或输入框样式；只有需要新的品牌装饰时才往 `app.css` 里加。

页签切换的过渡在 `App.tsx`：`<main key={view} className="view-enter">`，配合 `app.css` 里的
`viewIn` 关键帧，并遵循 `prefers-reduced-motion`。

## 本地运行

```bash
# 复制配置模板，填上数据库地址与账号
cp .env.example .env

# 首次需要先把前端构建出来（产物会被打进二进制）
make web         # 或 cd frontend && npm install && npm run build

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

首次访问会引导初始化：创建超级管理员账号（不属于任何家庭）。之后在「数据与连接 → 家庭与成员」里新建家庭、添加成员，成员登录后各自看自己的数据。

## 学时账户（按教练）

一个教练对应一个学时账户，账户归属于各自的用户（家庭成员之间独立）。在「学时账户」页点「添加教练学时」，选择/输入教练并填入购买的小时数（如 `20`）和累计充值金额。之后记课时，课程中的**教练**从已有学时账户下拉选择，会按该教练和本课时长自动扣减；同一教练名（去空格）才算同一账户。

- **体验课**：课程类型选「体验课」时，「计入报班学时」会自动取消并禁用，始终不扣学时。
- **自主练习等**：记课时可取消勾选「计入报班学时」，不占课时就不扣。
- 页面按教练显示购买总学时、累计充值、已消耗、剩余学时，并按历史平均课时估算还能上几节。
- 超级管理员可查看当前家庭（或全部家庭）内所有成员的学时账户，并代为增删改。
- 学时账户随 JSON 导入导出一起备份；清空数据时会一并清空（记得先导出）。

## 界面截图

下面的截图来自本地演示账号，页面使用独立的仿真数据，避免展示真实用户记录。

- 登录账号 `demo_tennis`
- 登录密码 `demo123456`
- 所属家庭「界面演示家庭」
- 演示数据包含课程、场地、球拍和两位教练的学时账户

部署到公开环境前，请删除或修改这个演示账号及其密码。

### 总览

![总览页面](docs/screenshots/overview.png)

总览页集中展示家庭花费、课程记录、技能掌握度和近期动态。学时账户的累计充值金额会计入总花费。

### 课程手记

![课程手记页面](docs/screenshots/lessons.png)

课程记录中的教练从学时账户下拉选择，课程时长会按选择的教练自动扣减学时。体验课和自主练习可以不计入学时消耗。

### 学时账户

![学时账户页面](docs/screenshots/hours.png)

学时账户同时展示购买总学时、累计充值、已消耗和剩余学时，方便核对课程消耗与充值金额。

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
- 备份：页面「数据与连接 → 导出 JSON」（超级管理员），或 `pg_dump tennis_journal`
- 超级管理员（`users.family_id` 为 NULL）不属于任何家庭，被删除家庭不会影响他的账号
