import { useMemo } from 'react'
import { BarItem } from '../components/ui/BarItem'
import { EmptyBox } from '../components/ui/EmptyBox'
import { Panel } from '../components/ui/Panel'
import { Tag } from '../components/ui/Tag'
import { COURT_TYPES } from '../constants'
import { useCosts, useSkillProgressMap } from '../hooks/useDerived'
import { useAppStore } from '../store/useAppStore'
import { fmtDate, lessonTitle, levelLabel, money, num, sortedLessons } from '../utils/format'
import { Button, Divider } from '@mui/material'

/** 家庭合计面板：普通成员看不到别人的明细，只看得到合计数字 */
function ScopePanel() {
  const summary = useAppStore((s) => s.data.summary)
  const me = useAppStore((s) => s.data.me)
  if (!summary || !me) return null

  const t = summary.familyTotals || {}
  const mine = summary.mine || {}
  const isSuper = me.role === 'super'
  const label = summary.scopeLabel || summary.familyName || ''
  const members = summary.members ? ` · ${summary.members} 人` : ''
  const subtitle = isSuper
    ? `统计范围：${label}${members}`
    : `统计范围：${me.familyName || '我的家庭'} 全部成员${members}`
  const mineLine = isSuper
    ? `我本人录入：${num(mine.lessons)} 堂课 · ${num(mine.bookings)} 次订场 · ${num(mine.rackets)} 支球拍 · ${money(mine.spend)}`
    : `其中我的记录：${num(mine.lessons)} 堂课 · ${num(mine.bookings)} 次订场 · ${num(mine.rackets)} 支球拍 · ${money(mine.spend)}`

  return (
    <Panel title="家庭合计" badge={<Tag>{label}</Tag>} className="scope-panel">
      <div className="scope-grid">
        <div>
          <b>{num(t.lessons)}</b>
          <span>课程</span>
        </div>
        <div>
          <b>{num(t.bookings)}</b>
          <span>订场</span>
        </div>
        <div>
          <b>{num(t.rackets)}</b>
          <span>球拍</span>
        </div>
        <div className="wide">
          <b>{money(t.spend)}</b>
          <span>家庭总花费</span>
        </div>
      </div>
      <p className="hint" style={{ margin: '10px 0 0' }}>
        {subtitle}
        <br />
        {mineLine}
      </p>
    </Panel>
  )
}

export function OverviewView() {
  const lessons = useAppStore((s) => s.data.lessons)
  const bookings = useAppStore((s) => s.data.bookings)
  const rackets = useAppStore((s) => s.data.rackets)
  const skills = useAppStore((s) => s.data.skills)
  const me = useAppStore((s) => s.data.me)
  const hours = useAppStore((s) => s.data.hours)
  const online = useAppStore((s) => s.online)
  const openModal = useAppStore((s) => s.openModal)

  const progress = useSkillProgressMap()
  const { bookingCost, hoursCost, racketCost, totalSpend } = useCosts()
  const accountCount = me?.role === 'super' ? hours?.family.length || 0 : hours?.mine.length || 0

  const totalMinutes = useMemo(
    () => lessons.reduce((s, l) => s + num(l.duration), 0),
    [lessons],
  )

  const stats: Array<[string, string | number, string, string]> = [
    [
      '累计课程',
      lessons.length,
      '堂课',
      `练习时长 ${(totalMinutes / 60).toFixed(1)} 小时`,
    ],
    [
      '累计花费',
      money(totalSpend),
      '',
      `订场 ${money(bookingCost)} · 学时充值 ${money(hoursCost)} · 球拍 ${money(racketCost)}`,
    ],
    ['订场次数', bookings.length, '次', `场地花费 ${money(bookingCost)}`],
    ['球拍装备', rackets.length, '支', `装备投入 ${money(racketCost)}`],
  ]

  const isEmpty = !lessons.length && !bookings.length && !rackets.length && accountCount === 0

  /* 最近的课 */
  const recent = useMemo(
    () =>
      sortedLessons(lessons)
        .slice(0, 5)
        .map(
          (l) => (
            <div className="tl-item" key={l.id}>
              <span className="tl-date">{fmtDate(l.date).slice(5)}</span>
              <span className="tl-text">
                <b>{lessonTitle(l)}</b>
                <small>
                  {(l.skills || [])
                    .map((s) => s.name + ' ' + levelLabel(s.level))
                    .join(' ／ ') || '未记录动作'}
                </small>
              </span>
            </div>
          ),
        ),
    [lessons],
  )

  /* 各技术大类的最高掌握度 */
  const groupBars = skills.map((s) => {
    const p = progress.get(s.id)
    const max = p?.max ?? 0
    return <BarItem key={s.id} label={s.name} value={max} max={5} gold={max >= 4} />
  })

  /* 进度领先的大类 */
  const topSkills = skills
    .map((s) => ({ s, p: progress.get(s.id) }))
    .filter((x) => (x.p?.count ?? 0) > 0)
    .sort((a, b) => (b.p!.max - a.p!.max) || (b.p!.count - a.p!.count))
    .slice(0, 6)
    .map((x) => (
      <BarItem
        key={x.s.id}
        label={`${x.s.name} · ${levelLabel(x.p!.max)}`}
        value={x.p!.max}
        max={5}
        gold={x.p!.max === 5}
      />
    ))

  /* 场地类型分布 */
  const typeCounts = COURT_TYPES.map((t) => ({
    t,
    n: bookings.filter((b) => b.type === t.id).length,
  }))
  const typeMax = Math.max(1, ...typeCounts.map((x) => x.n))

  /* 花费构成 */
  const expenseMax = Math.max(bookingCost, hoursCost, racketCost, 1)

  return (
    <section className="view" id="view-overview">
      <div id="overviewBody">
        <div className="stat-grid">
          {stats.map(([cap, val, unit, sub]) => (
            <div className="stat-card" key={cap}>
              <div className="cap">{cap}</div>
              <div className="val">
                {val}
                {unit && <small>{unit}</small>}
              </div>
              <div className="sub">{sub}</div>
            </div>
          ))}
        </div>

        <ScopePanel />

        {isEmpty ? (
          <EmptyBox
            title={online ? '数据库里还没有记录' : '等待数据库连接'}
            desc={
              online
                ? '从第一堂课、第一次订场或第一支球拍开始，把这一季的网球都留在 PostgreSQL 里。'
                : '连上后端后，这里会显示你的课程、订场与球拍。'
            }
            action={
              online && (
                <Button variant="contained" onClick={() => openModal({ kind: 'lesson' })}>
                  ＋ 记一堂课
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="two-col" style={{ marginBottom: 18 }}>
              <Panel title="最近的课" badge={<Tag>LATEST 5</Tag>}>
                <div className="timeline">
                  {recent.length ? recent : <p className="hint">还没有课程记录。</p>}
                </div>
              </Panel>

              <Panel
                title="技术大类掌握度"
                badge={<Tag>{skills.length} 类</Tag>}
              >
                <div className="bar-list">
                  {groupBars.length ? (
                    groupBars
                  ) : (
                    <p className="hint">还没有技术大类，可在「技术大类进度」页添加。</p>
                  )}
                </div>
              </Panel>
            </div>

            <div className="two-col">
              <Panel title="进度领先的大类">
                <div className="bar-list">
                  {topSkills.length ? (
                    topSkills
                  ) : (
                    <p className="hint">课程里还没有记录动作掌握度。</p>
                  )}
                </div>
              </Panel>

              <Panel title="场地类型" badge={<Tag>{bookings.length} 次</Tag>}>
                <div className="bar-list">
                  {typeCounts.map((x) => (
                    <BarItem
                      key={x.t.id}
                      label={x.t.label}
                      value={x.n}
                      max={typeMax}
                      gold={x.t.id === 'machine'}
                    />
                  ))}
                </div>
                <Divider />
                <p className="hint" style={{ margin: 0 }}>
                  订场花费{' '}
                  <b style={{ color: 'var(--grass-deep)' }}>{money(bookingCost)}</b>，其中发球机场{' '}
                  {bookings.filter((b) => b.type === 'machine').length} 次。
                </p>
              </Panel>
            </div>

            <Panel
              title="花费构成"
              badge={<Tag>累计 {money(totalSpend)}</Tag>}
              style={{ marginTop: 18 }}
            >
              <div className="bar-list">
                <BarItem label="订场" value={bookingCost} max={expenseMax} display={money(bookingCost)} />
                <BarItem
                  label="学时充值"
                  value={hoursCost}
                  max={expenseMax}
                  gold
                  display={money(hoursCost)}
                />
                <BarItem
                  label="球拍装备"
                  value={racketCost}
                  max={expenseMax}
                  display={money(racketCost)}
                />
              </div>
              <Divider />
              <p className="hint" style={{ margin: 0 }}>
                订场 <b style={{ color: 'var(--grass-deep)' }}>{money(bookingCost)}</b>（{bookings.length}{' '}
                次）· 学时充值 <b style={{ color: 'var(--grass-deep)' }}>{money(hoursCost)}</b>（
                {accountCount} 个账户）· 球拍装备{' '}
                <b style={{ color: 'var(--grass-deep)' }}>{money(racketCost)}</b>（{rackets.length} 支）。
              </p>
            </Panel>
          </>
        )}
      </div>
    </section>
  )
}
