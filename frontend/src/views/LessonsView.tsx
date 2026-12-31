import { usePagination } from '../hooks/usePagination'
import { Icon } from '../components/ui/Icon'
import { Button, IconButton, Tooltip } from '@mui/material'
import { SectionHead } from '../components/SectionHead'
import { SearchInput, Toolbar } from '../components/Toolbar'
import { EmptyBox } from '../components/ui/EmptyBox'
import { Pips } from '../components/ui/Pips'
import { Tag } from '../components/ui/Tag'
import { useAppStore } from '../store/useAppStore'
import { askConfirm } from '../store/useConfirmStore'
import {
  dateParts,
  lessonTitle,
  levelLabel,
  num,
  typeOf,
} from '../utils/format'

export function LessonsView() {
  const metrics = useAppStore((s) => s.data.metrics)
  const accounts = metrics?.accounts
  const all = useAppStore((s) => s.data.me?.role === 'super' ? s.data.summary?.familyTotals.lessons : s.data.summary?.mine.lessons) ?? 0
  const filters = useAppStore((s) => s.filters)
  const setFilter = useAppStore((s) => s.setFilter)
  const openModal = useAppStore((s) => s.openModal)
  const removeRecord = useAppStore((s) => s.removeRecord)

  const q = filters.lesson.trim().toLowerCase()

  const { listRef, list, start, total, status, pager } = usePagination('lessons', { q })

  const onDelete = async (id: string) => {
    if (!(await askConfirm('确定删除这堂课程记录吗？', { title: '确认操作', destructive: true }))) return
    await removeRecord('lessons', id)
  }

  return (
    <section className="view">
      <SectionHead
        view="lessons"
        action={
          <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'lesson' })}>
            记一堂课
          </Button>
        }
      />

      <Toolbar count={`共 ${total} / ${all} 堂`}>
        <SearchInput
          id="lessonSearch"
          value={filters.lesson}
          onChange={(v) => setFilter('lesson', v)}
          placeholder="搜索动作、教练、笔记…"
        />
      </Toolbar>

      <div ref={listRef} className="card-list">
        {status || (list.length === 0 ? (
          <EmptyBox
            title={q ? '没有匹配的课程' : '还没有课程记录'}
            desc={q ? '换个关键词试试。' : '记下第一堂课：练了什么动作、练到哪一步、下次要改什么。'}
            action={
              !q && (
                <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'lesson' })}>
                  记一堂课
                </Button>
              )
            }
          />
        ) : (
          list.map((l, i) => {
            const d = dateParts(l.date)
            const account = accounts?.find((a) => a.id === l.hoursAccountId)
            const bk = l.booking
            const no = String(total - start - i).padStart(3, '0')
            const mood = num(l.mood)

            return (
              <article className="lesson-card" key={l.id}>
                <div className="date-block">
                  <span className="md">{d.md}</span>
                  <span className="ym">{d.yyyy}</span>
                  <span className="wd">
                    {d.wd} {l.time || ''}
                  </span>
                </div>

                <div className="lesson-body">
                  <div className="lesson-top">
                    <div style={{ minWidth: 0 }}>
                      <div className="lesson-no">LESSON No. {no}</div>
                      <div className="lesson-title">{lessonTitle(l)}</div>
                      <div className="lesson-meta">
                        <span><Icon name="clock" size={14} />{num(l.duration)} 分钟</span>
                        {account && l.countHours && l.kind !== '体验课' && l.kind !== '自主练习' && (
                          <span><Icon name="minus-circle" size={14} />扣减 {account.displayName} 的学时</span>
                        )}
                        {bk ? (
                          <span>
                            <Icon name="map-pin" size={14} />{bk.name} · {typeOf(bk.type).label}
                          </span>
                        ) : null}
                        <span className="mood">
                          状态{' '}
                          {Array.from({ length: 5 }, (_, i) => (
                            <i key={i} className={i < mood ? 'on' : ''} />
                          ))}
                        </span>
                      </div>
                    </div>

                    <div className="card-actions">
                      <Tooltip title="编辑" arrow placement="top">
                        <IconButton size="small" onClick={() => openModal({ kind: 'lesson', id: l.id, lesson: l, booking: bk })} >
                          <Icon name="edit-2" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="删除" arrow placement="top">
                        <IconButton size="small" color="error" onClick={() => onDelete(l.id)}>
                          <Icon name="trash-2" />
                        </IconButton>
                      </Tooltip>
                    </div>
                  </div>

                  {(l.skills || []).length > 0 && (
                    <div className="skill-chips">
                      {(l.skills || []).map((s, i) => (
                        <Tag
                          tone="skill"
                          key={`${l.id}-${i}`}
                          sx={{
                            fontSize: '11.5px',
                            letterSpacing: 0,
                            '& .MuiChip-label': {
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '7px',
                              px: '10px',
                              py: '5px',
                            },
                          }}
                        >
                          <b style={{ fontWeight: 600, color: 'var(--grass-deep)' }}>{s.name}</b>
                          <Pips level={s.level} gold />
                          <span
                            style={{
                              color: 'var(--gold)',
                              fontFamily: 'var(--sans)',
                              fontSize: '10.5px',
                              letterSpacing: '.06em',
                            }}
                          >
                            {levelLabel(s.level)}
                          </span>
                        </Tag>
                      ))}
                    </div>
                  )}

                  {l.notes && <div className="lesson-note">{l.notes}</div>}
                  {l.nextFocus && (
                    <div className="lesson-note" style={{ borderTop: 0, paddingTop: 2 }}>
                      <strong>下次重点：</strong>
                      {l.nextFocus}
                    </div>
                  )}
                </div>
              </article>
            )
          })
        ))}
      </div>
      {pager}
    </section>
  )
}
