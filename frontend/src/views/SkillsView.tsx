import { usePagination } from '../hooks/usePagination'
import { Icon } from '../components/ui/Icon'
import { SectionHead } from '../components/SectionHead'
import { SearchInput, Toolbar } from '../components/Toolbar'
import { EmptyBox } from '../components/ui/EmptyBox'
import { Sparkline } from '../components/ui/Sparkline'
import { useAppStore } from '../store/useAppStore'
import { levelLabel, num } from '../utils/format'
import { Button, IconButton, LinearProgress, Tooltip } from '@mui/material'
import { askConfirm } from '../store/useConfirmStore'

export function SkillsView() {
  const skills = useAppStore((s) => s.data.metrics?.skills) ?? []
  const filters = useAppStore((s) => s.filters)
  const setFilter = useAppStore((s) => s.setFilter)
  const openModal = useAppStore((s) => s.openModal)
  const removeRecord = useAppStore((s) => s.removeRecord)
  const q = filters.skill.trim().toLowerCase()
  const { listRef, list, total: shown, status, pager } = usePagination('skills', { q })
  const groups = new Map<string, typeof list>()
  for (const skill of list) {
    if (!groups.has(skill.category)) groups.set(skill.category, [])
    groups.get(skill.category)!.push(skill)
  }
  const visibleGroups = Array.from(groups, ([cat, items]) => ({ cat, items }))

  const onDelete = async (id: string) => {
    if (!(await askConfirm('确定从动作库删除吗？已记录的课程明细会保留名称快照。', { title: '确认操作', destructive: true }))) return
    await removeRecord('skills', id)
  }

  return (
    <section className="view">
      <SectionHead
        view="skills"
        action={
          <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'skill' })}>
            添加大类
          </Button>
        }
      />

      <Toolbar count={`共 ${shown} / ${skills.length} 项`}>
        <SearchInput
          id="skillSearch"
          value={filters.skill}
          onChange={(v) => setFilter('skill', v)}
          placeholder="搜索大类名称…"
        />
      </Toolbar>

      <div ref={listRef} id="skillGroups">
        {status || (list.length === 0 ? (
          <EmptyBox
            title={q ? '没有匹配的大类' : '技术大类库是空的'}
            desc={q ? '换个关键词试试。' : '添加一个你想练的大类，之后在课程里给它打分。'}
            action={
              !q && (
                <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'skill' })}>
                  添加大类
                </Button>
              )
            }
          />
        ) : (
          visibleGroups.map((g) => (
            <div className="skill-group" key={g.cat}>
              <div className="group-head">
                <h3>{g.cat}</h3>
                <span className="rule" />
                <span className="cnt">{g.items.length} 项</span>
              </div>
              <div className="skill-grid">
                {g.items.map((s) => {
                  const p = { history: s.history, max: skills.find((item) => item.id === s.id)?.max ?? 0,
                    latest: s.history.at(-1)?.level ?? 0, count: s.history.length }
                  const idle = p.count === 0
                  return (
                    <div className={`skill-card${idle ? ' idle' : ''}`} key={s.id}>
                      <div className="skill-top">
                        <div>
                          <div className="skill-name">{s.name}</div>
                          <div className="skill-sub">
                            {idle
                              ? '尚未在课程中记录'
                              : `记录 ${p.count} 次 · 最近 ${levelLabel(p.latest)}`}
                          </div>
                        </div>
                        <div className="card-actions">
                          <Tooltip title="编辑" arrow placement="top">
                            <IconButton size="small" onClick={() => openModal({ kind: 'skill', id: s.id, skill: s })} >
                              <Icon name="edit-2" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="删除" arrow placement="top">
                            <IconButton size="small" color="error" onClick={() => onDelete(s.id)}>
                              <Icon name="trash-2" />
                            </IconButton>
                          </Tooltip>
                        </div>
                      </div>

                      <div className="progress-row">
                        <LinearProgress
                          variant="determinate"
                          value={p.max * 20}
                          color={p.max >= 5 ? 'secondary' : 'primary'}
                          aria-label={`${s.name} 历史最高掌握度`}
                          sx={{ flex: 1, minWidth: 0, height: 7 }}
                        />
                        <span className="progress-label">
                          {p.max ? `${p.max} · ${levelLabel(p.max)}` : '未开始'}
                        </span>
                      </div>

                      <div className="skill-foot">
                        <Sparkline history={p.history} />
                        <span className="skill-empty">
                          目标 {num(s.target) || 5} · {levelLabel(s.target || 5)}
                        </span>
                      </div>

                      {s.note && <div className="skill-note">{s.note}</div>}
                    </div>
                  )
                })}
              </div>
            </div>
          ))
        ))}
      </div>
      {pager}
    </section>
  )
}
