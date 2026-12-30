import type { Booking } from '../types'
import { num, todayStr } from './format'
import { monthBuckets } from './months'

export function completedSessions(bookings: Booking[], today = todayStr()) {
  return bookings.filter((b) => (!b.status || b.status === 'done') && b.date && b.date <= today)
}

export function playStats(sessions: Booking[]) {
  return {
    minutes: sessions.reduce((sum, b) => sum + Math.max(0, num(b.duration)), 0),
    count: sessions.length,
    days: new Set(sessions.map((b) => b.date)).size,
    free: sessions.filter((b) => num(b.cost) === 0).length,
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

export function dailyPlay(sessions: Booking[], start: string, end: string) {
  const groups = new Map<string, Booking[]>()
  const date = new Date(start + 'T00:00:00Z')
  while (date.toISOString().slice(0, 10) <= end) {
    groups.set(date.toISOString().slice(0, 10), [])
    date.setUTCDate(date.getUTCDate() + 1)
  }
  for (const session of sessions) groups.get(session.date)?.push(session)
  return Array.from(groups, ([key, group]) => ({ key, ...playStats(group) }))
}

export function monthlyPlay(sessions: Booking[], start: string, end: string) {
  const included = sessions.filter((b) => b.date >= start && b.date <= end)
  const groups = monthBuckets<Booking[]>(start, end, () => [])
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
