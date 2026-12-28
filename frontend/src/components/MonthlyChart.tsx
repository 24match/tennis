import { useState, type ReactNode } from 'react'
import { Button, MenuItem, Select, TextField } from '@mui/material'
import { Panel } from './ui/Panel'

interface Range {
  start: string
  end: string
  custom: boolean
}

export function MonthlyPanel({ title, entries, children }: {
  title: string
  entries: { date: string }[]
  children: (range: Range) => ReactNode
}) {
  const years = [...new Set(entries.map((e) => e.date.slice(0, 4)))].sort().reverse()
  if (!years.length) years.push(String(new Date().getFullYear()))
  const [year, setYear] = useState('')
  const [range, setRange] = useState({ start: '', end: '' })
  const active = years.includes(year) ? year : years[0]
  const custom = !!(range.start || range.end)
  const start = range.start || (custom ? years[years.length - 1] : active) + '-01-01'
  const end = range.end || (custom ? years[0] : active) + '-12-31'
  const invalid = !!(range.start && range.end && range.start > range.end)
  const reset = () => {
    setRange({ start: '', end: '' })
  }

  return (
    <Panel
      title={title}
      style={{ marginTop: 18 }}
      actions={
        <Select
          size="small"
          inputProps={{ 'aria-label': '统计年份' }}
          value={custom ? 'custom' : active}
          onChange={(e) => {
            setYear(e.target.value)
            reset()
          }}
        >
          {custom && <MenuItem disabled value="custom">自定义日期</MenuItem>}
          {years.map((y) => <MenuItem key={y} value={y}>{y} 年</MenuItem>)}
        </Select>
      }
    >
      <div className="chart-dates">
        {(['start', 'end'] as const).map((side) => (
          <TextField
            key={side}
            fullWidth={false}
            name={side}
            size="small"
            label={side === 'start' ? '开始日期' : '结束日期'}
            type="date"
            value={range[side]}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: '9999-12-31' } }}
            onChange={(e) => setRange({ ...range, [side]: e.target.value })}
          />
        ))}
        <Button size="small" disabled={!custom} onClick={reset}>重置</Button>
      </div>
      {invalid ? <p role="alert">结束日期不能早于开始日期。</p> : children({ start, end, custom })}
    </Panel>
  )
}

export function MonthlyBars<T extends { key: string }>({ months, value, format, detail }: {
  months: T[]
  value: (month: T) => number
  format: (value: number) => string
  detail: (month: T, label: string) => ReactNode
}) {
  const [selected, setSelected] = useState<string>()
  if (!months.length) return <p className="hint">所选日期内暂无记录。</p>
  const peak = months.reduce((max, m) => Math.max(max, value(m)), 1)
  const month = months.find((m) => m.key === selected)
    ?? [...months].reverse().find((m) => value(m) > 0) ?? months[0]
  const sameYear = months[0].key.slice(0, 4) === months[months.length - 1].key.slice(0, 4)
  const label = (key: string) => sameYear ? Number(key.slice(5)) + '月' : key

  return (
    <>
      <div className="monthly-scroll">
        <div className="monthly-plot" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(${sameYear ? 22 : 72}px, 1fr))` }}>
          {months.map((m) => (
            <button
              type="button"
              key={m.key}
              aria-label={`${label(m.key)} ${format(value(m))}`}
              aria-pressed={month.key === m.key}
              onClick={() => setSelected(m.key)}
            >
              <span className="monthly-track">
                {value(m) > 0 && (
                  <span className="monthly-bar" style={{ height: `${value(m) / peak * 100}%` }}>
                    <span>{format(value(m))}</span>
                  </span>
                )}
              </span>
              <span>{label(m.key)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="monthly-detail" aria-live="polite">{detail(month, label(month.key))}</div>
    </>
  )
}
