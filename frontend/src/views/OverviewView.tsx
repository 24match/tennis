import { Icon, type IconName } from '../components/ui/Icon'
import { useMemo } from 'react'
import { MonthlyPlay } from '../components/MonthlyPlay'
import { playSessions, playStats } from '../utils/play'
import { MonthlyExpenses } from '../components/MonthlyExpenses'
import { BarItem } from '../components/ui/BarItem'
import { EmptyBox } from '../components/ui/EmptyBox'
import { Panel } from '../components/ui/Panel'
import { Tag } from '../components/ui/Tag'
import { COURT_TYPES } from '../constants'
import { useCosts, useSkillProgressMap } from '../hooks/useDerived'
import { useAppStore } from '../store/useAppStore'
import { fmtDate, fmtHours, lessonTitle, levelLabel, money, num, sortedLessons } from '../utils/format'
import { Button, Divider } from '@mui/material'

/** 总览快速录入：直接打开对应表单，不必先切到明细页 */
function QuickAdd() {
  const openModal = useAppStore((s) => s.openModal)
  const actions: Array<{
    icon: IconName
    label: string
    hint: string
    onClick: () => void
  }> = [
    {
      icon: 'book-open', label: '记一堂课', hint: '课程与场地一起记',
      onClick: () => openModal({ kind: 'lesson' }),
    },
    {
      icon: 'activity', label: '记一次打球', hint: '自主练习 / 场地',
      onClick: () => openModal({ kind: 'booking' }),
    },
    {
      icon: 'shopping-bag', label: '记装备花费', hint: '球拍、球鞋等',
      onClick: () => openModal({ kind: 'racket' }),
    },
    {
      icon: 'gift', label: '添加教练学时', hint: '充值与购课',
      onClick: () => openModal({ kind: 'hours' }),
    },
  ]

  return (
    <Panel icon="plus-circle" title="快速录入" badge={<Tag>QUICK ADD</Tag>}>
      <div className="quick-add">
        {actions.map((a) => (
          <Button
            key={a.label}
            variant="outlined"
            startIcon={<Icon name={a.icon} />}
            onClick={a.onClick}
          >
            <span className="quick-add-text">
              <b>{a.label}</b>
              <small>{a.hint}</small>
            </span>
          </Button>
        ))}
      </div>
    </Panel>
  )
}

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
    ? `我本人录入：${num(mine.lessons)} 堂课 · ${num(mine.bookings)} 条场地记录 · ${num(mine.rackets)} 件装备 · ${money(mine.spend)}`
    : `其中我的记录：${num(mine.lessons)} 堂课 · ${num(mine.bookings)} 条场地记录 · ${num(mine.rackets)} 件装备 · ${money(mine.spend)}`

  return (
    <Panel icon="users" title="家庭合计" badge={<Tag>{label}</Tag>} className="scope-panel">
      <div className="scope-grid">
        <div>
          <b>{num(t.lessons)}</b>
          <span>课程</span>
        </div>
        <div>
          <b>{num(t.bookings)}</b>
          <span>场地</span>
        </div>
        <div>
          <b>{num(t.rackets)}</b>
          <span>装备</span>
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
  const { bookingCost, hoursCost, equipmentCost, totalSpend, expenses } = useCosts()
  const accountCount = me?.role === 'super' ? hours?.family.length || 0 : hours?.mine.length || 0

  const sessions = playSessions(bookings, lessons)
  const play = playStats(sessions)
  const totalMinutes = useMemo(
    () => lessons.reduce((s, l) => s + num(l.duration), 0),
    [lessons],
  )

  const stats: Array<[IconName, string, string | number, string, string[]]> = [
    [
      'book-open', '累计课程',
      lessons.length,
      '堂课',
      [`课程时长 ${(totalMinutes / 60).toFixed(1)} 小时`],
    ],
    [
      'credit-card', '累计花费',
      money(totalSpend),
      '',
      [`场地 ${money(bookingCost)}`, `学时充值 ${money(hoursCost)}`, `装备 ${money(equipmentCost)}`],
    ],
    ['activity', '打球次数', play.count, '次', [`${fmtHours(play.minutes / 60)} 小时`, `${play.days} 天`, `免费 ${play.free} 次`]],
    ['shopping-bag', '装备花费', money(equipmentCost), '', [`累计购入 ${rackets.length} 件装备`]],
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
                  {l.skills?.length ? l.skills.map((s, i) => (
                    <span key={i}>{s.name} {levelLabel(s.level)}</span>
                  )) : '未记录动作'}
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
    n: sessions.filter((b) => b.type === t.id).length,
  }))
  const typeMax = Math.max(1, ...typeCounts.map((x) => x.n))

  /* 花费构成 */
  const expenseMax = Math.max(bookingCost, hoursCost, equipmentCost, 1)

  return (
    <section className="view" id="view-overview">
      <div id="overviewBody">
        <div className="stat-grid">
          {stats.map(([icon, cap, val, unit, sub]) => (
            <div className="stat-card" key={cap}>
              <div className="cap"><Icon name={icon} size={19} />{cap}</div>
              <div className="val">
                {val}
                {unit && <small>{unit}</small>}
              </div>
              <div className="sub">{sub.map((item) => <span key={item}>{item}</span>)}</div>
            </div>
          ))}
        </div>

        <QuickAdd />

        <ScopePanel />

        {isEmpty ? (
          <EmptyBox
            title={online ? '还没有记录' : '暂时无法加载记录'}
            desc={
              online
                ? '从第一堂课、第一次打球或第一件装备开始记录吧。'
                : '重新连接后，这里会显示你的课程、场地记录与装备。'
            }
            action={
              online && (
                <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'lesson' })}>
                  记一堂课
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="two-col" style={{ marginBottom: 18 }}>
              <Panel icon="file-text" title="最近的课" badge={<Tag>LATEST 5</Tag>}>
                <div className="timeline">
                  {recent.length ? recent : <p className="hint">还没有课程记录。</p>}
                </div>
              </Panel>

              <Panel
                icon="target" title="技术大类掌握度"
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
              <Panel icon="trending-up" title="进度领先的大类">
                <div className="bar-list">
                  {topSkills.length ? (
                    topSkills
                  ) : (
                    <p className="hint">课程里还没有记录动作掌握度。</p>
                  )}
                </div>
              </Panel>

              <Panel icon="map-pin" title="场地类型" badge={<Tag>已打 {play.count} 次</Tag>}>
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
                  已完成 {play.count} 次，其中免费场 {play.free} 次，发球机场 {sessions.filter((b) => b.type === 'machine').length} 次。
                </p>
              </Panel>
            </div>

            <MonthlyPlay sessions={sessions} onAdd={() => openModal({ kind: 'booking' })} />

            <Panel
              icon="pie-chart" title="花费构成"
              badge={<Tag>累计 {money(totalSpend)}</Tag>}
              style={{ marginTop: 18 }}
            >
              <div className="bar-list">
                <BarItem label="场地" value={bookingCost} max={expenseMax} display={money(bookingCost)} />
                <BarItem
                  label="学时充值"
                  value={hoursCost}
                  max={expenseMax}
                  gold
                  display={money(hoursCost)}
                />
                <BarItem
                  label="装备花费"
                  value={equipmentCost}
                  max={expenseMax}
                  display={money(equipmentCost)}
                />
              </div>
              <Divider />
              <p className="hint" style={{ margin: 0 }}>
                场地 <b style={{ color: 'var(--grass-deep)' }}>{money(bookingCost)}</b>（{bookings.filter((b) => b.status !== 'cancelled').length}{' '}
                次）· 学时充值 <b style={{ color: 'var(--grass-deep)' }}>{money(hoursCost)}</b>（
                {accountCount} 个账户）· 装备花费{' '}
                <b style={{ color: 'var(--grass-deep)' }}>{money(equipmentCost)}</b>（{rackets.length} 件）。
              </p>
            </Panel>
            <MonthlyExpenses {...expenses} />
          </>
        )}
      </div>
    </section>
  )
}
