import type { Booking, CoachHour, Racket } from '../types'
import { monthBuckets } from './months'
import { toCents } from './format'

export interface Expense {
  date: string
  kind: 'booking' | 'equipment' | 'hours'
  cents: number
}

export function expenseEntries(bookings: Booking[], equipment: Racket[], accounts: CoachHour[]) {
  const entries: Expense[] = []
  let undated = 0
  bookings.forEach((b) => entries.push({ date: b.date, kind: 'booking', cents: toCents(b.cost) }))
  equipment.forEach((r) => entries.push({ date: r.buyDate, kind: 'equipment', cents: toCents(r.cost) }))
  for (const account of accounts) {
    for (const payment of account.recharges ?? [{ at: '', amount: account.totalCost }]) {
      if (!payment.at) undated += toCents(payment.amount)
      else entries.push({ date: payment.at.slice(0, 10), kind: 'hours', cents: toCents(payment.amount) })
    }
  }
  return { entries, undated }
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
