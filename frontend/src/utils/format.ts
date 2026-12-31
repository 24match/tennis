import { BOOKING_STATUS, COURT_TYPES, LEVELS } from '../constants'
import type { Booking, CoachHourAccount, Lesson } from '../types'

/* ---------------- 基础工具 ---------------- */

/** 生成一个本地唯一 id（与旧版 uid 规则一致：r + 时间戳36进制 + 随机串） */
export const uid = (): string =>
  'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

/** 安全转数字：非有限数一律归零 */
export const num = (v: unknown): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/** 今天，格式 YYYY-MM-DD */
export const todayStr = (): string => {
  const d = new Date()
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** 把 YYYY-MM-DD 拆成展示用的月日 / 年份 / 星期 */
export function dateParts(ds?: string): { md: string; yyyy: string; wd: string } {
  const d = new Date((ds || todayStr()) + 'T00:00:00')
  const pad = (n: number) => String(n).padStart(2, '0')
  if (Number.isNaN(d.getTime())) return { md: '--.--', yyyy: '----', wd: '' }
  return {
    md: pad(d.getMonth() + 1) + '.' + pad(d.getDate()),
    yyyy: String(d.getFullYear()),
    wd: WEEKDAYS[d.getDay()],
  }
}

/** 2026-09-18 → 2026.09.18 */
export const fmtDate = (ds?: string): string => (ds || '').replace(/-/g, '.')

/** 金额：¥ + 千分位，最多两位小数 */
export const money = (n: unknown): string =>
  '¥' +
  (Number(n) || 0).toLocaleString('zh-CN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })

/** 学时：最多保留两位小数 */
export const fmtHours = (n: unknown): string =>
  (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('zh-CN', { maximumFractionDigits: 2 })

/** 掌握度标签 */
export const levelLabel = (v: unknown): string =>
  (LEVELS.find((l) => l.v === Number(v)) || { label: '未开始' }).label

/** 场地类型（含兜底） */
export const typeOf = (id: unknown) =>
  COURT_TYPES.find((t) => t.id === id) || COURT_TYPES[COURT_TYPES.length - 1]

/** 场地状态标签 */
export const statusLabel = (id: unknown): string =>
  (BOOKING_STATUS.find((s) => s.id === id) || BOOKING_STATUS[0]).label

/**
 * 剩余学时按「每堂课平均时长」折算成还能上几节课。
 */
export function lessonsLeft(acc?: CoachHourAccount | null): number {
  if (!acc) return 0
  const avg = acc.lessonCount > 0 ? (acc.usedHours * 60) / acc.lessonCount : 0
  if (!avg) return 0
  return Math.floor((acc.remainingHours * 60) / avg)
}

/* ---------------- 金额：按「分」做整数累加 ----------------
   避免 0.1 + 0.2 这类浮点误差（曾出现 229.2300000000002 这种显示）。 */

export const toCents = (n: unknown): number => Math.round((Number(n) || 0) * 100)
export const fromCents = (c: number): number => c / 100

export const sumCost = (list: unknown[]): number =>
  fromCents(list.reduce<number>((s, x) => s + toCents(x), 0))

/* ---------------- 排序 ---------------- */

/** 课程按日期 + 时间倒序 */
export const sortedLessons = (lessons: Lesson[]): Lesson[] =>
  [...lessons].sort((a, b) =>
    (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')),
  )

/** 场地按日期 + 时段倒序 */
export const sortedBookings = (bookings: Booking[]): Booking[] =>
  [...bookings].sort((a, b) =>
    (b.date + (b.timeSlot || '')).localeCompare(a.date + (a.timeSlot || '')),
  )

/* ---------------- 其它 ---------------- */

/** 只放行 http/https，避免把 javascript: 之类的地址写进 href */
export function safeUrl(url?: string): string {
  const u = (url || '').trim()
  if (!u) return ''
  return /^https?:\/\//i.test(u) ? u : ''
}

/** 课程标题：类型 + 教练 */
export function lessonTitle(l: Pick<Lesson, 'kind' | 'coach'>): string {
  const parts: string[] = []
  if (l.kind) parts.push(l.kind)
  if (l.coach) parts.push(l.coach)
  return parts.length ? parts.join(' · ') : '训练记录'
}

/** 把 "19:00–20:00" 拆成起止时间 */
export function splitSlot(s?: string): [string, string] {
  const m = String(s || '').match(/(\d{1,2}:\d{2})\s*[-–—~至]\s*(\d{1,2}:\d{2})/)
  const pad = (v: string) => (v.length === 4 ? '0' + v : v)
  return m ? [pad(m[1]), pad(m[2])] : ['', '']
}
