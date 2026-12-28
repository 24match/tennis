import { useMemo } from 'react'
import { useAppStore } from '../store/useAppStore'
import { expenseEntries } from '../utils/expenses'
import { num, sumCost } from '../utils/format'

export interface SkillProgress {
  history: Array<{ date: string; level: number }>
  max: number
  latest: number
  count: number
}

/**
 * 每个技术大类的掌握进度。
 * 取历次课程中该大类的最高掌握度；老数据没有 skillId 时按名称匹配。
 */
export function useSkillProgressMap(): Map<string, SkillProgress> {
  const skills = useAppStore((s) => s.data.skills)
  const lessons = useAppStore((s) => s.data.lessons)

  return useMemo(() => {
    const map = new Map<string, SkillProgress>()
    const byName = new Map<string, string>()
    skills.forEach((s) => byName.set(s.name, s.id))

    const ordered = [...lessons].sort((a, b) =>
      (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')),
    )

    ordered.forEach((l) => {
      ;(l.skills || []).forEach((ls) => {
        const id = ls.skillId || byName.get(ls.name)
        if (!id) return
        const entry = map.get(id) || { history: [], max: 0, latest: 0, count: 0 }
        const level = num(ls.level)
        entry.history.push({ date: l.date, level })
        entry.max = Math.max(entry.max, level)
        entry.latest = level
        entry.count += 1
        map.set(id, entry)
      })
    })
    return map
  }, [skills, lessons])
}

export interface Costs {
  bookingCost: number
  hoursCost: number
  equipmentCost: number
  totalSpend: number
  expenses: ReturnType<typeof expenseEntries>
}

/** 花费汇总。金额一律按「分」做整数累加，避免浮点误差。 */
export function useCosts(): Costs {
  const bookings = useAppStore((s) => s.data.bookings)
  const rackets = useAppStore((s) => s.data.rackets)
  const summary = useAppStore((s) => s.data.summary)
  const me = useAppStore((s) => s.data.me)
  const hours = useAppStore((s) => s.data.hours)

  return useMemo(() => {
    const activeBookings = bookings.filter((b) => b.status !== 'cancelled')
    const bookingCost = sumCost(activeBookings.map((b) => b.cost))
    const equipmentCost = sumCost(rackets.map((r) => r.cost))
    const visibleAccounts = me?.role === 'super' ? hours?.family : hours?.mine
    const fallbackHoursCost = sumCost((visibleAccounts || []).map((a) => a.totalCost))
    const scopedTotals = me?.role === 'super' ? summary?.familyTotals : summary?.mine
    const summaryHoursCost = Number(scopedTotals?.hoursCost)
    const hoursCost = Number.isFinite(summaryHoursCost) ? summaryHoursCost : fallbackHoursCost
    const totalSpend = sumCost([bookingCost, hoursCost, equipmentCost])
    const expenses = expenseEntries(activeBookings, rackets, visibleAccounts || [])
    return { bookingCost, hoursCost, equipmentCost, totalSpend, expenses }
  }, [bookings, hours, me, rackets, summary])
}
