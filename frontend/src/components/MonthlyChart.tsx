import { Icon } from './ui/Icon'
import { useState, type ReactNode } from 'react'
import { todayStr } from '../utils/format'
import { playPeriod, type PlayPeriod } from '../utils/play'
import { Button, MenuItem, Select, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material'
import { Panel } from './ui/Panel'

interface Range {
  start: string
  end: string
  custom: boolean
  calendar?: ReturnType<typeof playPeriod>
}

export function MonthlyPanel({ title, entries, children, enableCalendar }: {
  title: string
  enableCalendar?: boolean
  entries: { date: string }[]
  children: (range: Range) => ReactNode
}) {
  const [period, setPeriod] = useState<PlayPeriod | 'year'>('year')
  const [anchor, setAnchor] = useState(todayStr)
  const calendar = period === 'year' ? undefined : playPeriod(anchor, period)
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
      icon={enableCalendar ? 'calendar' : 'bar-chart-2'}
      title={title}
      style={{ marginTop: 18 }}
      actions={
        !calendar && <Select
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
      {enableCalendar && (
        <div className="play-period">
          <ToggleButtonGroup size="small" exclusive value={period} aria-label="统计周期"
            onChange={(_, value) => { if (value) { setPeriod(value); setAnchor(todayStr()) } }}>
            <ToggleButton value="year">按年</ToggleButton>
            <ToggleButton value="month">按月</ToggleButton>
            <ToggleButton value="week">按周</ToggleButton>
          </ToggleButtonGroup>
          {calendar && period !== 'year' && (
            <div className="play-navigation">
              <Button size="small" startIcon={<Icon name="chevron-left" />} onClick={() => setAnchor(playPeriod(anchor, period, -1).start)}>
                {period === 'week' ? '上周' : '上月'}
              </Button>
              <strong>{period === 'month' ? calendar.start.slice(0, 7) : calendar.start + ' 至 ' + calendar.end.slice(calendar.start.slice(0, 4) === calendar.end.slice(0, 4) ? 5 : 0)}</strong>
              <Button size="small" endIcon={<Icon name="chevron-right" />} disabled={calendar.end >= todayStr()} onClick={() => setAnchor(playPeriod(anchor, period, 1).start)}>
                {period === 'week' ? '下周' : '下月'}
              </Button>
              <Button size="small" onClick={() => setAnchor(todayStr())}>{period === 'week' ? '本周' : '本月'}</Button>
            </div>
          )}
        </div>
      )}
      {calendar ? children({ start: calendar.start, end: calendar.end, calendar, custom: false }) : <>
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
          <Button startIcon={<Icon name="rotate-ccw" />} size="small" disabled={!custom} onClick={reset}>重置</Button>
        </div>
        {invalid ? <p role="alert">结束日期不能早于开始日期。</p> : children({ start, end, custom })}
      </>}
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
