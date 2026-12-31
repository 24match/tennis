import { monthBuckets } from './months'

export interface Expense {
  date: string
  kind: 'booking' | 'equipment' | 'hours'
  cents: number
}

export function monthlyExpenses(entries: Expense[], start: string, end: string) {
  const empty = (key: string) => ({ key, booking: 0, equipment: 0, hours: 0, total: 0 })
  const months = monthBuckets(start, end, empty)
  let total = 0
  for (const { date, kind, cents } of entries) {
    if (date < start || date > end) continue
    const key = date.slice(0, 7)
    const month = months.get(key) ?? empty(key)
    month[kind] += cents
    month.total += cents
    total += cents
    months.set(key, month)
  }
  return { months: [...months.values()].sort((a, b) => a.key.localeCompare(b.key)), total }
}
