/**
 * 与 Go 后端 models.go 中的结构一一对应。
 * 字段的 JSON 标签即接口返回的键名。
 */

export interface User {
  id: string
  username: string
  displayName: string
  role: 'super' | 'member'
  familyId: string
  familyName: string
  totalHours: number
}

export interface Family {
  id: string
  name: string
  members?: number
}

export interface Totals {
  lessons: number
  bookings: number
  rackets: number
  minutes: number
  bookingCost: number
  lessonCost: number
  hoursCost: number
  racketCost: number
  spend: number
}

export interface Summary {
  scope: 'own' | 'family' | 'all'
  scopeLabel: string
  familyId: string
  familyName: string
  members: number
  mine: Totals
  familyTotals: Totals
}

export interface Recharge {
  giftHours?: number
  hours?: number
  at: string
  amount: number
}

export interface CoachHour {
  recharges?: Recharge[]
  revision?: string
  id: string
  userId?: string
  familyId?: string
  coach: string
  totalHours: number
  totalCost: number
  note: string
  createdAt: string
}

export interface CoachHourAccount extends CoachHour {
  displayName: string
  usedHours: number
  remainingHours: number
  lessonCount: number
}

export interface HoursSummary {
  mine: CoachHourAccount[]
  family: CoachHourAccount[]
}

export interface Skill {
  id: string
  name: string
  category: string
  target: number
  note: string
  order: number
}

export interface LessonSkill {
  skillId: string
  name: string
  level: number
  note: string
}

export interface Lesson {
  hoursAccountId?: string
  id: string
  date: string
  time: string
  kind: string
  coach: string
  duration: number
  cost: number
  bookingId: string
  mood: number
  notes: string
  nextFocus: string
  skills: LessonSkill[]
  countHours: boolean
  createdAt: string
  familyId?: string
  userId?: string
  owner?: string
}

export interface Booking {
  id: string
  date: string
  name: string
  type: string
  surface: string
  city: string
  address: string
  mapUrl: string
  timeSlot: string
  duration: number
  cost: number
  status: string
  partners: string
  notes: string
  createdAt: string
  familyId?: string
  userId?: string
  owner?: string
  /** 由同家庭同行家人同步过来的副本，指向原始场地 id */
  syncedFrom?: string
  /** 原始记录下拉选中的同家庭同行成员 id */
  partnerUserId?: string
}

export interface Racket {
  category?: string
  id: string
  buyDate: string
  brand: string
  model: string
  cost: number
  shop: string
  strings: string
  notes: string
  createdAt: string
  familyId?: string
  userId?: string
  owner?: string
}

/** /api/state 返回的整包数据 */
export interface PlayDay {
  date: string
  type: string
  count: number
  minutes: number
  free: number
}

export interface FamilyStats extends Family {
  games: number
  minutes: number
  lastPlay: string | null
  cents: number
}

export interface Dashboard {
  familyStats: FamilyStats[]
  remainingHours: number
  families: Family[]
  summary: Summary
  days: PlayDay[]
  entries: import('./utils/expenses').Expense[]
  undated: number
  bookingCount: number
  courts: { type: string; n: number; linked: number; spend: number }[]
  categories: { name: string; total: number }[]
  venues: Pick<Booking, 'date' | 'name' | 'surface' | 'type' | 'timeSlot'>[]
  coaches: string[]
  accounts: Pick<CoachHourAccount, 'id' | 'userId' | 'familyId' | 'coach' | 'displayName'>[]
  skills: (Omit<Skill, 'note'> & { max: number; count: number })[]
  recent: Pick<Lesson, 'id' | 'date' | 'time' | 'kind' | 'coach' | 'skills'>[]
}

export interface AppData {
  metrics?: Dashboard
  version: number
  demo: boolean
  me: User | null
  families: Family[]
  summary: Summary | null
  hours: HoursSummary | null
  skills: Skill[]
  lessons: Lesson[]
  bookings: Booking[]
  rackets: Racket[]
  coachHours: CoachHour[]
}

export interface Filters {
  lesson: string
  skill: string
  court: string
  courtType: string
  /** 场地记录是否关联课程：all | lesson | practice */
  courtLesson: string
  racket: string
}

/** 弹窗类型：由 kind 决定渲染哪个表单组件 */
export type ModalKind =
  | 'lesson'
  | 'booking'
  | 'skill'
  | 'racket'
  | 'hours'
  | 'family'
  | 'member'
  | 'password'
  | 'members'

/** 合并录入弹窗的一次提交：课程类型同时写场地与课程，自主练习只写场地 */
export interface SessionPayload {
  booking?: Booking | null
  lesson?: Lesson | null
  /** 把原课程记录转换成场地记录时，需要删除的课程 id */
  deleteLessonId?: string
  /** 下拉选中的同家庭同行成员 id，非空时后端同步场地记录给该成员 */
  partnerUserId?: string
}

export interface ModalState {
  kind: ModalKind
  booking?: Booking
  lesson?: Lesson
  racket?: Racket
  skill?: Skill
  account?: CoachHourAccount
  addRecharge?: boolean
  /** 编辑时的主键；新建时为空 */
  id?: string
  /** 「成员列表」弹窗专用 */
  familyId?: string
  familyName?: string
}

export interface HealthInfo {
  database?: string
  app_version?: string
  counts?: { lessons: number; bookings: number; skills: number }
}

export interface AuthStatus {
  needSetup: boolean
  authed: boolean
  me: User | null
}
