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
