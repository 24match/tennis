import type { PlayDay } from '../types'

/** 以本地日期字符串为边界，在 UTC 日历上移日，避免夏令时造成跳日。 */
export function playWindow(days: PlayDay[], today: string, length: number) {
  const end = Date.parse(today)
  const buckets = new Map<string, { count: number; minutes: number; free: number }>()
  for (let i = 2 * length - 1; i >= 0; i--) {
    const date = new Date(end - i * 86400000).toISOString().slice(0, 10)
    buckets.set(date, { count: 0, minutes: 0, free: 0 })
  }
  for (const day of days) {
    const bucket = buckets.get(day.date)
    if (!bucket) continue
    bucket.count += day.count
    bucket.minutes += day.minutes
    bucket.free += day.free
  }
  const labels = [...buckets.keys()].slice(length).map(date => date.slice(5).replace('-', '/'))
  const rows = [...buckets.values()]
  function metric(field: 'count' | 'minutes' | 'free') {
    const values = rows.map(row => row[field])
    const data = values.slice(length)
    const total = data.reduce((sum, n) => sum + n, 0)
    const previous = values.slice(0, length).reduce((sum, n) => sum + n, 0)
    const change = previous ? Math.round((total - previous) * 1000 / previous) / 10 : null
    const comparison = change === null ? (total ? '新增' : '无记录')
      : change === 0 ? '持平' : (change > 0 ? '+' : '') + change + '%'
    const trend = change === null || change === 0 ? 'neutral' as const
      : change > 0 ? 'up' as const : 'down' as const
    return { data, total, comparison, trend, labels }
  }
  return { count: metric('count'), minutes: metric('minutes'), free: metric('free') }
}

export type PlayMetric = ReturnType<typeof playWindow>['minutes']
