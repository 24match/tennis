import { Icon } from './ui/Icon'
import { useState } from 'react'
import { Button } from '@mui/material'
import type { Booking } from '../types'
import { fmtHours } from '../utils/format'
import { dailyPlay, monthlyPlay } from '../utils/play'
import { MonthlyBars, MonthlyPanel } from './MonthlyChart'

const metrics = {
  minutes: { label: '打球时长', unit: '小时', display: (n: number) => fmtHours(n / 60) },
  count: { label: '打球次数', unit: '次', display: String },
  days: { label: '打球天数', unit: '天', display: String },
  free: { label: '免费场次', unit: '次', display: String },
}
type Metric = keyof typeof metrics

export function MonthlyPlay({ sessions, onAdd }: { sessions: Booking[]; onAdd: () => void }) {
  const [metric, setMetric] = useState<Metric>('minutes')
  const current = metrics[metric]
  return (
    <MonthlyPanel title="打球统计" entries={sessions} enableCalendar>
      {({ start, end, calendar }) => {
        const { total, months } = monthlyPlay(sessions, start, end)
        return (
          <>
            <div className="play-metrics" role="group" aria-label="选择打球统计指标">
              {(Object.keys(metrics) as Metric[]).map((key) => (
                <button type="button" key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
                  {metrics[key].label}
                  <span><strong>{metrics[key].display(total[key])}</strong> {metrics[key].unit}</span>
                </button>
              ))}
            </div>
            {calendar ? (
              <div className="play-calendar">
                {['一', '二', '三', '四', '五', '六', '日'].map((d) => <span key={d}>周{d}</span>)}
                {dailyPlay(sessions, start, end).map((day, i) => (
                  <div key={day.key} className={day.count ? 'played' : undefined}
                    style={{ gridColumnStart: i === 0 ? calendar.leading + 1 : undefined }}
                    aria-label={`${day.key} 打球 ${day.count} 次`}>
                    <span>{Number(day.key.slice(-2))}</span>
                    <b>{day.count ? metric === 'days' ? '✓' : current.display(day[metric]) : '–'}</b>
                  </div>
                ))}
              </div>
            ) : total.count ? (
              <MonthlyBars
                key={start + end}
                months={months}
                value={(m) => m[metric]}
                format={(n) => current.display(n) + ' ' + current.unit}
                detail={(m, label) => (
                  <>
                    <strong>{label} · {fmtHours(m.minutes / 60)} 小时</strong>
                    <span>打球 {m.count} 次</span>
                    <span>共 {m.days} 天</span>
                    <span>免费 {m.free} 次</span>
                    <span>场均 {m.count ? fmtHours(m.minutes / m.count / 60) : 0} 小时</span>
                  </>
                )}
              />
            ) : <p className="hint">所选日期内还没有已完成的场地或课程记录。</p>}
            <div className="play-footer">
              <span>{calendar ? `绿色表示打过球的日期，当前显示${current.label}（${current.unit}）。` : '点击指标切换图表。'}统计截至今天已完成的场地记录与课程（已关联场地记录的课程不重复计），免费场也计入。同一天打多场只算一天。</span>
              <Button startIcon={<Icon name="plus" />} size="small" variant="outlined" onClick={onAdd}>记一次打球</Button>
            </div>
          </>
        )
      }}
    </MonthlyPanel>
  )
}
