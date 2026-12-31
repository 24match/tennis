import { useEffect, useRef, useState } from 'react'
import { Pagination, useMediaQuery } from '@mui/material'
import { useAppStore } from '../store/useAppStore'

import { apiFetch } from '../api/client'
import { brands } from '../utils/brands'
import type { Booking, Lesson, Racket, Skill, CoachHourAccount } from '../types'

interface Lists {
  bookings: Booking & { lesson?: Lesson; lessonCount: number }
  lessons: Lesson & { booking?: Booking }
  rackets: Racket
  skills: Skill & { history: { level: number }[] }
  hours: CoachHourAccount
}
interface Page<T> { page: number; total: number; items: T[] }

const pageSize = 20

export function usePagination<K extends keyof Lists>(resource: K, filters: Record<string, string> = {}) {
  const family = useAppStore((s) => s.familyView)
  const data = useAppStore((s) => s.data)
  const compact = useMediaQuery('(max-width:480px)')
  const listRef = useRef<HTMLDivElement>(null)
  const params = new URLSearchParams({ ...filters, family })
  if (resource === 'rackets' && filters.q) {
    for (const { name, cn } of brands) {
      if (name.toLowerCase().includes(filters.q) || cn.includes(filters.q)) {
        params.append('brand', name.toLowerCase())
        params.append('brand', cn)
      }
    }
  }
  const path = resource + '?' + params
  const key = JSON.stringify([data.me?.id, path])
  const [cursor, setCursor] = useState({ key, page: 1 })
  if (cursor.key !== key) setCursor({ key, page: 1 })
  const page = cursor.key === key ? cursor.page : 1
  const [result, setResult] = useState<Page<Lists[K]> & { key: string }>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const delay = filters.q ? 220 : 0
  useEffect(() => {
    if (!data.me) return
    let active = true
    setError('')
    const timer = setTimeout(async () => {
      try {
        const received = await apiFetch<Page<Lists[K]>>(`/pages/${path}&page=${page}`)
        if (!active) return
        setResult({ ...received, key })
        if (received.page !== page) setCursor({ key, page: received.page })
      } catch {
        if (active) setError('列表读取失败')
      }
    }, delay)
    return () => { active = false; clearTimeout(timer) }
  }, [key, path, page, data, retry, delay])

  const current = result?.key === key ? result : undefined
  const total = current?.total ?? 0
  const count = Math.ceil(total / pageSize)
  const start = (page - 1) * pageSize
  const end = Math.min(start + pageSize, total)
  const status = error ? (
    <div role="alert">{error} <button onClick={() => setRetry(retry + 1)}>重试</button></div>
  ) : !current || current.page !== page ? <div role="status" className="hint">正在读取记录…</div> : null
  const pager = count > 1 && (
    <div className="list-pager">
      <span aria-live="polite">第 {start + 1}–{end} 条，共 {total} 条</span>
      <Pagination
        aria-label="列表分页"
        count={count}
        page={page}
        color="primary"
        shape="rounded"
        size={compact ? 'small' : 'medium'}
        siblingCount={compact ? 0 : 1}
        getItemAriaLabel={(type, n) => type === 'page' ? `第 ${n} 页` : type === 'previous' ? '上一页' : '下一页'}
        onChange={(_, next) => {
          if (next === page) return
          setCursor({ key, page: next })
          listRef.current?.scrollIntoView({ block: 'start' })
        }}
      />
    </div>
  )
  return { listRef, start, total, list: current?.items ?? [], status, pager }
}
