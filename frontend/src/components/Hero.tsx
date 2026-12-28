import { useAppStore } from '../store/useAppStore'
import { useSkillProgressMap } from '../hooks/useDerived'
import { completedSessions, playStats } from '../utils/play'
import { fmtHours } from '../utils/format'
import { CourtCrest } from './ui/CourtCrest'

/** 顶部横幅：站名 + 四项统计 */
export function Hero() {
  const lessons = useAppStore((s) => s.data.lessons)
  const bookings = useAppStore((s) => s.data.bookings)
  const skills = useAppStore((s) => s.data.skills)
  const progress = useSkillProgressMap()

  const play = playStats(completedSessions(bookings))
  const practiced = skills.filter((s) => (progress.get(s.id)?.count ?? 0) > 0).length

  const stats: Array<[string | number, string]> = [
    [lessons.length, 'LESSONS'],
    [fmtHours(play.minutes / 60), 'PLAY HRS'],
    [practiced, 'GROUPS'],
    [play.count, 'SESSIONS'],
  ]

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
        <div className="hero-stats">
          {stats.map(([v, l]) => (
            <div className="hero-stat" key={l}>
              <b>{v}</b>
              <span>{l}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="court-line" aria-hidden="true" />
    </header>
  )
}
