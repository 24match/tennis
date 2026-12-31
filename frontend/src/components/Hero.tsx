import { useAppStore } from '../store/useAppStore'
import { dailyPlay, playPeriod } from '../utils/play'
import { fmtHours, todayStr } from '../utils/format'
import { CourtCrest } from './ui/CourtCrest'
import playedBall from './ui/played-ball.png'

const weekdays = ['一', '二', '三', '四', '五', '六', '日']

function PlayWeek() {
  const sessions = useAppStore((s) => s.data.metrics?.days)
  const today = todayStr()
  const { start, end } = playPeriod(today, 'week')
  const days = dailyPlay(sessions ?? [], start, end)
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
                  <img src={playedBall} width={21} height={21} alt="" />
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
