import { useAppStore } from '../store/useAppStore'
import { playSessions, dailyPlay, playPeriod } from '../utils/play'
import { fmtHours, todayStr } from '../utils/format'
import { CourtCrest } from './ui/CourtCrest'

const weekdays = ['一', '二', '三', '四', '五', '六', '日']

function PlayWeek() {
  const bookings = useAppStore((s) => s.data.bookings)
  const lessons = useAppStore((s) => s.data.lessons)
  const today = todayStr()
  const { start, end } = playPeriod(today, 'week')
  const days = dailyPlay(playSessions(bookings, lessons, today), start, end)
  const played = days.filter((day) => day.count > 0)
  const minutes = played.reduce((sum, day) => sum + day.minutes, 0)

  return (
    <section className="hero-week" aria-label="本周打球日历">
      <div className="hero-week-summary">
        <span>本周已打球 <b>{played.length}</b> 天</span>
        <span><b>{fmtHours(minutes / 60)}</b> 小时</span>
      </div>
      <div className="hero-week-days">
        {days.map((day, i) => {
          const label = `${day.key} 周${weekdays[i]}`
          const detail = day.count ? `，打球 ${day.count} 次，共 ${fmtHours(day.minutes / 60)} 小时` : ''
          return (
            <time key={day.key} dateTime={day.key} aria-current={day.key === today ? 'date' : undefined}
              aria-label={label + detail} title={label + detail}>
              {weekdays[i]}
              <span>
                {day.count ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="11" fill="currentColor" />
                    <path d="M6 3Q16 12 6 21M18 3Q8 12 18 21" transform="rotate(35 12 12)"
                      fill="none" stroke="var(--grass-deep)" strokeWidth="1.6" />
                  </svg>
                ) : Number(day.key.slice(-2))}
              </span>
            </time>
          )
        })}
      </div>
    </section>
  )
}

export function Hero() {
  return (
    <header className="hero">
      <div className="wrap hero-inner">
        <div className="crest">
          <CourtCrest ticks />
        </div>
        <div className="hero-copy">
          <p className="eyebrow">THE GRASS COURT NOTEBOOK &nbsp;·&nbsp; EST. 2026</p>
          <h1>网球课记</h1>
          <p className="hero-sub">每一次挥拍，都值得被记下。</p>
        </div>
        <PlayWeek />
      </div>
      <div className="court-line" aria-hidden="true" />
    </header>
  )
}
