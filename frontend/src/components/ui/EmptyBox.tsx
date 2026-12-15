import type { ReactNode } from 'react'

/** 空状态占位 */
export function EmptyBox({
  title,
  desc,
  action,
}: {
  title: string
  desc: string
  action?: ReactNode
}) {
  return (
    <div className="empty">
      <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.4">
        <circle cx="32" cy="32" r="21" />
        <path d="M17 18c9 7 9 21 0 28M47 18c-9 7-9 21 0 28" strokeLinecap="round" />
      </svg>
      <h4>{title}</h4>
      <p>{desc}</p>
      {action}
    </div>
  )
}
