import type { Booking, Lesson } from '../types'
import { num, todayStr } from './format'
import { monthBuckets } from './months'

/** 计入「打球」统计的一条记录：场地记录，或没有关联已完成场地记录的课程（上课也算打过球） */
export type PlaySession = Booking & { fromLesson?: boolean }

export function completedSessions(bookings: Booking[], today = todayStr()) {
  return bookings.filter((b) => (!b.status || b.status === 'done') && b.date && b.date <= today)
}

/** 课程的场地类型：兼容历史课程，只有发球机练习对应发球机场，其余归入「其他场地」 */
const lessonCourtType = (kind: string) => (kind === '发球机练习' ? 'machine' : 'other')

function lessonSession(l: Lesson): PlaySession {
  return {
    id: l.id,
    date: l.date,
    name: l.kind || '课程',
    type: lessonCourtType(l.kind),
    surface: '',
    city: '',
    address: '',
    mapUrl: '',
    timeSlot: l.time || '',
    duration: num(l.duration),
    cost: 0,
    status: 'done',
    partners: l.coach || '',
    notes: '',
    createdAt: l.createdAt || '',
    familyId: l.familyId,
    userId: l.userId,
    owner: l.owner,
    fromLesson: true,
  }
}

/**
 * 截至今天已完成的「打球」记录：场地记录 + 还没有被已完成场地记录计入的课程。
 * 课程保存时通常会自动写入关联的场地记录，此时只取场地记录，避免同一次上课算两遍；
 * 历史课程没有关联场地记录（或关联记录缺失/未完成）时，按课程本身的日期与时长计入。
 */
export function playSessions(bookings: Booking[], lessons: Lesson[], today = todayStr()): PlaySession[] {
  // 家人共享副本与原始场地同时可见时，只按原始场地计数，避免重复统计
  const allIds = new Set(bookings.map((b) => b.id))
  const done = completedSessions(bookings, today).filter(
    (b) => !b.syncedFrom || !allIds.has(b.syncedFrom),
  )
  const counted = new Set(done.map((b) => b.id))
  const classes = lessons
    .filter((l) => l.date && l.date <= today && !(l.bookingId && counted.has(l.bookingId)))
    .map(lessonSession)
  return [...done, ...classes]
}

export function playStats(sessions: PlaySession[]) {
  return {
    minutes: sessions.reduce((sum, b) => sum + Math.max(0, num(b.duration)), 0),
    count: sessions.length,
    days: new Set(sessions.map((b) => b.date)).size,
    // 免费场次只针对场地记录；课程没有场地费用概念，不计为免费场
    free: sessions.filter((b) => !b.fromLesson && num(b.cost) === 0).length,
  }
}

export type PlayPeriod = 'week' | 'month'

// 用 UTC 计算纯日期，避免夏令时改变一天的长度。anchor 来自本地日历。
export function playPeriod(anchor: string, period: PlayPeriod, offset = 0) {
  const date = new Date(anchor + 'T00:00:00Z')
  const iso = () => date.toISOString().slice(0, 10)
  const weekday = () => (date.getUTCDay() + 6) % 7
  if (period === 'week') date.setUTCDate(date.getUTCDate() - weekday() + offset * 7)
  else date.setUTCMonth(date.getUTCMonth() + offset, 1)
  const start = iso()
  const leading = weekday()
  if (period === 'week') date.setUTCDate(date.getUTCDate() + 6)
  else date.setUTCMonth(date.getUTCMonth() + 1, 0)
  return { start, end: iso(), leading }
}

export function dailyPlay(sessions: PlaySession[], start: string, end: string) {
  const groups = new Map<string, PlaySession[]>()
  const date = new Date(start + 'T00:00:00Z')
  while (date.toISOString().slice(0, 10) <= end) {
    groups.set(date.toISOString().slice(0, 10), [])
    date.setUTCDate(date.getUTCDate() + 1)
  }
  for (const session of sessions) groups.get(session.date)?.push(session)
  return Array.from(groups, ([key, group]) => ({ key, ...playStats(group) }))
}

export function monthlyPlay(sessions: PlaySession[], start: string, end: string) {
  const included = sessions.filter((b) => b.date >= start && b.date <= end)
  const groups = monthBuckets<PlaySession[]>(start, end, () => [])
  for (const session of included) {
    const key = session.date.slice(0, 7)
    const group = groups.get(key) ?? []
    group.push(session)
    groups.set(key, group)
  }
  const months = [...groups].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, group]) => ({ key, ...playStats(group) }))
  return { months, total: playStats(included) }
}
