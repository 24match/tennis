import type { PlayDay } from '../types'
import { monthBuckets } from './months'

export function playStats(sessions: PlayDay[]) {
  return {
    minutes: sessions.reduce((sum, b) => sum + b.minutes, 0),
    count: sessions.reduce((sum, b) => sum + b.count, 0),
    days: new Set(sessions.map((b) => b.date)).size,
    free: sessions.reduce((sum, b) => sum + b.free, 0),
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

export function dailyPlay(sessions: PlayDay[], start: string, end: string) {
  const groups = new Map<string, PlayDay[]>()
  const date = new Date(start + 'T00:00:00Z')
  while (date.toISOString().slice(0, 10) <= end) {
    groups.set(date.toISOString().slice(0, 10), [])
    date.setUTCDate(date.getUTCDate() + 1)
  }
  for (const session of sessions) groups.get(session.date)?.push(session)
  return Array.from(groups, ([key, group]) => ({ key, ...playStats(group) }))
}

export function monthlyPlay(sessions: PlayDay[], start: string, end: string) {
  const included = sessions.filter((b) => b.date >= start && b.date <= end)
  const groups = monthBuckets<PlayDay[]>(start, end, () => [])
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
