-- 网球课记 · PostgreSQL 表结构
-- 服务启动时自动执行（全部 IF NOT EXISTS，可重复运行）
-- 若你已有自己的库，可单独执行本文件完成建表。

-- 动作库
CREATE TABLE IF NOT EXISTS skills (
    id           TEXT PRIMARY KEY,
    name         TEXT        NOT NULL,
    category     TEXT        NOT NULL DEFAULT '',
    target_level SMALLINT    NOT NULL DEFAULT 5,
    note         TEXT        NOT NULL DEFAULT '',
    sort_order   INTEGER     NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 课程记录
CREATE TABLE IF NOT EXISTS lessons (
    id           TEXT PRIMARY KEY,
    lesson_date  DATE        NOT NULL,
    start_time   TEXT        NOT NULL DEFAULT '',
    kind         TEXT        NOT NULL DEFAULT '',
    coach        TEXT        NOT NULL DEFAULT '',
    duration_min INTEGER     NOT NULL DEFAULT 0,
    cost         NUMERIC(10,2) NOT NULL DEFAULT 0,
    booking_id   TEXT        NOT NULL DEFAULT '',
    mood         SMALLINT    NOT NULL DEFAULT 3,
    notes        TEXT        NOT NULL DEFAULT '',
    next_focus   TEXT        NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 每堂课练过的动作及当次掌握度（1 初识 / 2 分解 / 3 连贯 / 4 对抗 / 5 实战）
-- skill_name 为快照，动作库改名或删除后历史记录依然可读
CREATE TABLE IF NOT EXISTS lesson_skills (
    lesson_id  TEXT     NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    row_order  INTEGER  NOT NULL,
    skill_id   TEXT     NOT NULL DEFAULT '',
    skill_name TEXT     NOT NULL DEFAULT '',
    level      SMALLINT NOT NULL DEFAULT 1,
    note       TEXT     NOT NULL DEFAULT '',
    PRIMARY KEY (lesson_id, row_order)
);

-- 订场记录：outdoor 室外 / indoor 室内 / machine 发球机 / other 其他
CREATE TABLE IF NOT EXISTS bookings (
    id           TEXT          PRIMARY KEY,
    play_date    DATE          NOT NULL,
    name         TEXT          NOT NULL,
    court_type   TEXT          NOT NULL DEFAULT 'other',
    surface      TEXT          NOT NULL DEFAULT '',
    city         TEXT          NOT NULL DEFAULT '',
    address      TEXT          NOT NULL DEFAULT '',
    map_url      TEXT          NOT NULL DEFAULT '',
    time_slot    TEXT          NOT NULL DEFAULT '',
    duration_min INTEGER       NOT NULL DEFAULT 0,
    cost         NUMERIC(10,2) NOT NULL DEFAULT 0,
    status       TEXT          NOT NULL DEFAULT 'done',
    partners     TEXT          NOT NULL DEFAULT '',
    notes        TEXT          NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- 老库升级：已存在的 lessons 表补上 cost 列（幂等）
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS cost NUMERIC(10,2) NOT NULL DEFAULT 0;

-- 空值为旧课程，仍按课程所属人和教练名匹配。
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS hours_account_id TEXT NOT NULL DEFAULT '';
-- 该堂课是否计入报班学时消耗（自主练习等可选「否」，避免误扣课时）
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS count_hours BOOLEAN NOT NULL DEFAULT true;

-- 装备花费，沿用原球拍表以兼容旧数据
CREATE TABLE IF NOT EXISTS rackets (
    id           TEXT          PRIMARY KEY,
    buy_date     DATE          NOT NULL,
    brand        TEXT          NOT NULL DEFAULT '',
    model        TEXT          NOT NULL DEFAULT '',
    cost         NUMERIC(10,2) NOT NULL DEFAULT 0,
    shop         TEXT          NOT NULL DEFAULT '',
    strings      TEXT          NOT NULL DEFAULT '',
    notes        TEXT          NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lessons_date  ON lessons (lesson_date DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings (play_date DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_type ON bookings (court_type);
CREATE INDEX IF NOT EXISTS idx_rackets_date   ON rackets (buy_date DESC);
CREATE INDEX IF NOT EXISTS idx_lesson_skills_skill ON lesson_skills (skill_id);

/* ================= 账号与家庭 =================
   层级：家庭 families → 用户 users → 业务记录（记录带 family_id + user_id）
   角色：super（超级管理员，不属于任何家庭，可看所有家庭的明细）
         member（普通成员，只看自己的明细 + 所在家庭的合计） */

CREATE TABLE IF NOT EXISTS families (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- family_id 允许为 NULL：超级管理员是平台账号，不隶属于任何家庭
CREATE TABLE IF NOT EXISTS users (
    id           TEXT PRIMARY KEY,
    family_id    TEXT REFERENCES families(id) ON DELETE CASCADE,
    username     TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL DEFAULT '',
    role         TEXT NOT NULL DEFAULT 'member',
    pass_hash    TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 老库升级：早期版本 family_id 是 NOT NULL，这里放开（幂等）
ALTER TABLE users ALTER COLUMN family_id DROP NOT NULL;

-- 报班学时账户（旧版单总学时字段，保留兼容；实际使用见下方 coach_hours 表）
ALTER TABLE users ADD COLUMN IF NOT EXISTS total_hours NUMERIC(10,2) NOT NULL DEFAULT 0;

-- 教练学时账户：一个用户在一个教练处有一条记录，记录购买与赠送的总学时与累计充值金额。
-- 已消耗由课程时长按「用户 + 教练」自动汇总，剩余 = 总学时 - 已消耗。
-- 同一用户下教练名唯一，避免重复建账。
CREATE TABLE IF NOT EXISTS coach_hours (
    id           TEXT          PRIMARY KEY,
    user_id      TEXT          NOT NULL,
    family_id    TEXT          NOT NULL DEFAULT '',
    coach        TEXT          NOT NULL,
    total_hours  NUMERIC(10,2) NOT NULL DEFAULT 0,
    total_cost   NUMERIC(12,2) NOT NULL DEFAULT 0,
    note         TEXT          NOT NULL DEFAULT '',
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ   NOT NULL DEFAULT now(),
    UNIQUE (user_id, coach)
);
ALTER TABLE coach_hours ADD COLUMN IF NOT EXISTS total_cost NUMERIC(12,2) NOT NULL DEFAULT 0;
-- 充值明细按录入的本地时间保存。旧账户保留原累计金额，等待补录。
ALTER TABLE coach_hours ADD COLUMN IF NOT EXISTS recharges JSONB;
CREATE INDEX IF NOT EXISTS idx_coach_hours_user   ON coach_hours (user_id);
CREATE INDEX IF NOT EXISTS idx_coach_hours_family ON coach_hours (family_id);

CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
);

-- 业务记录归属：老数据留空，初始化超级管理员时统一归入第一个家庭
ALTER TABLE lessons  ADD COLUMN IF NOT EXISTS family_id TEXT NOT NULL DEFAULT '';
ALTER TABLE lessons  ADD COLUMN IF NOT EXISTS user_id   TEXT NOT NULL DEFAULT '';
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS family_id TEXT NOT NULL DEFAULT '';
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS user_id   TEXT NOT NULL DEFAULT '';
-- 同行家人共享同步产生的场地副本：指向原始场地记录，避免家庭合计重复统计
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS synced_from TEXT NOT NULL DEFAULT '';
-- 原始场地记录上记住下拉选中的同家庭同行成员，编辑时保持同步关系
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS partner_user_id TEXT NOT NULL DEFAULT '';
ALTER TABLE rackets  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT '网球拍';
ALTER TABLE rackets  ADD COLUMN IF NOT EXISTS family_id TEXT NOT NULL DEFAULT '';
ALTER TABLE rackets  ADD COLUMN IF NOT EXISTS user_id   TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_lessons_family  ON lessons (family_id);
CREATE INDEX IF NOT EXISTS idx_lessons_user    ON lessons (user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_family ON bookings (family_id);
CREATE INDEX IF NOT EXISTS idx_bookings_user   ON bookings (user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_synced_from ON bookings (synced_from);
CREATE INDEX IF NOT EXISTS idx_rackets_family  ON rackets (family_id);
CREATE INDEX IF NOT EXISTS idx_rackets_user    ON rackets (user_id);
CREATE INDEX IF NOT EXISTS idx_users_family    ON users (family_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user   ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expire ON sessions (expires_at);
