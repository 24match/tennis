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

-- 球拍记录：记录买入的球拍与花费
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
ALTER TABLE rackets  ADD COLUMN IF NOT EXISTS family_id TEXT NOT NULL DEFAULT '';
ALTER TABLE rackets  ADD COLUMN IF NOT EXISTS user_id   TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_lessons_family  ON lessons (family_id);
CREATE INDEX IF NOT EXISTS idx_lessons_user    ON lessons (user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_family ON bookings (family_id);
CREATE INDEX IF NOT EXISTS idx_bookings_user   ON bookings (user_id);
CREATE INDEX IF NOT EXISTS idx_rackets_family  ON rackets (family_id);
CREATE INDEX IF NOT EXISTS idx_rackets_user    ON rackets (user_id);
CREATE INDEX IF NOT EXISTS idx_users_family    ON users (family_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user   ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expire ON sessions (expires_at);
