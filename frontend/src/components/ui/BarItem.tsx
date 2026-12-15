import { LinearProgress } from '@mui/material'

/** 横向进度条条目：标签 + MUI LinearProgress + 数值 */
export function BarItem({
  label,
  value,
  max,
  gold = false,
  display,
}: {
  label: string
  value: number
  max: number
  gold?: boolean
  display?: React.ReactNode
}) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0
  // 计数类显示整数；金额等小数最多两位，避免长浮点把数值列撑破
  const shown =
    display != null
      ? display
      : Number.isInteger(value)
        ? value
        : value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })

  return (
    <div className="bar-item">
      <span className="lbl" title={label}>
        {label}
      </span>
      <LinearProgress
        variant="determinate"
        value={pct}
        color={gold ? 'secondary' : 'primary'}
        aria-label={label}
        sx={{ minWidth: 0 }}
      />
      <span className="num">{shown}</span>
    </div>
  )
}
