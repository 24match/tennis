import { Icon } from '../components/ui/Icon'
import { useMemo, type CSSProperties } from 'react'
import { SectionHead } from '../components/SectionHead'
import { SearchInput, Toolbar } from '../components/Toolbar'
import { EmptyBox } from '../components/ui/EmptyBox'
import { Tag } from '../components/ui/Tag'
import { COURT_TYPES } from '../constants'
import { useAppStore } from '../store/useAppStore'
import { fmtDate, fmtHours, money, num, safeUrl, sortedBookings, statusLabel, sumCost, typeOf } from '../utils/format'
import { Button, IconButton, ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material'
import { askConfirm } from '../store/useConfirmStore'

export function CourtsView() {
  const bookings = useAppStore((s) => s.data.bookings)
  const lessons = useAppStore((s) => s.data.lessons)
  const filters = useAppStore((s) => s.filters)
  const setFilter = useAppStore((s) => s.setFilter)
  const openModal = useAppStore((s) => s.openModal)
  const removeRecord = useAppStore((s) => s.removeRecord)

  const q = filters.court.trim().toLowerCase()

  /** 各场地类型的次数与花费 */
  const typeStats = useMemo(
    () =>
      COURT_TYPES.map((t) => ({
        t,
        n: bookings.filter((b) => b.type === t.id).length,
        spend: sumCost(
          bookings.filter((b) => b.type === t.id && b.status !== 'cancelled').map((b) => b.cost),
        ),
      })),
    [bookings],
  )

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: bookings.length }
    COURT_TYPES.forEach((t) => {
      c[t.id] = bookings.filter((b) => b.type === t.id).length
    })
    return c
  }, [bookings])

  const list = useMemo(() => {
    return sortedBookings(bookings).filter(
      (b) =>
        (filters.courtType === 'all' || b.type === filters.courtType) &&
        (!q ||
          [b.name, b.city, b.address, b.partners, b.notes, b.surface]
            .join(' ')
            .toLowerCase()
            .includes(q)),
    )
  }, [bookings, filters.courtType, q])

  const onDelete = async (id: string) => {
    if (!(await askConfirm('确定删除这条场地记录吗？关联课程会保留。', { title: '确认操作', destructive: true }))) return
    await removeRecord('bookings', id)
  }

  return (
    <section className="view">
      <SectionHead
        view="courts"
        action={
          <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'booking' })}>
            记一次打球
          </Button>
        }
      />

      <div id="courtStats">
        <div className="court-summary">
          {typeStats.map((c) => (
            <div className="court-type-stat" key={c.t.id}>
              <span className="type-icon" style={{ color: c.t.color }}>
                {c.t.icon}
              </span>
              <span>
                <b>{c.n} 条</b>
                <span>
                  {c.t.label} · {money(c.spend)}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <Toolbar count={`共 ${list.length} / ${bookings.length} 条`}>
        <ToggleButtonGroup
          value={filters.courtType}
          exclusive
          size="small"
          aria-label="按场地类型筛选"
          onChange={(_, v: string | null) => v && setFilter('courtType', v)}
        >
          {[{ id: 'all', label: '全部' }, ...COURT_TYPES.map((t) => ({ id: t.id, label: t.label }))].map(
            (o) => (
              <ToggleButton key={o.id} value={o.id} aria-label={`${o.label} ${counts[o.id] ?? 0} 条`}>
                {o.label} {counts[o.id] ?? 0}
              </ToggleButton>
            ),
          )}
        </ToggleButtonGroup>
        <SearchInput
          id="courtSearch"
          value={filters.court}
          onChange={(v) => setFilter('court', v)}
          placeholder="搜索场地、地址…"
        />
      </Toolbar>

      <div className="card-list" id="courtList">
        {list.length === 0 ? (
          <EmptyBox
            title={q || filters.courtType !== 'all' ? '没有匹配的场地记录' : '还没有场地记录'}
            desc="记录球场和打球时长，免费场也能计入打球统计。"
            action={
              <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'booking' })}>
                记一次打球
              </Button>
            }
          />
        ) : (
          list.map((b) => {
            const t = typeOf(b.type)
            const addr = [b.city, b.address].filter(Boolean).join(' · ')
            const linked = lessons.filter((l) => l.bookingId === b.id).length
            const mapUrl = safeUrl(b.mapUrl)

            return (
              <article
                className="court-card"
                key={b.id}
                style={{ '--type-color': t.color } as CSSProperties}
              >
                <div>
                  <div className="court-title">
                    {b.name}
                    <Tag tone="outline" sx={{ color: t.color }}>
                      {t.icon} {t.label}
                    </Tag>
                    <Tag tone="neutral">{statusLabel(b.status)}</Tag>
                  </div>

                  <div className="court-meta">
                    <span><Icon name="calendar" size={14} />{fmtDate(b.date)}</span>
                    {b.timeSlot ? <span>{b.timeSlot}</span> : null}
                    <span><Icon name="clock" size={14} />{fmtHours(num(b.duration) / 60)} 小时</span>
                    {b.surface ? <span>{b.surface}</span> : null}
                    {linked ? <span><Icon name="book-open" size={14} />关联 {linked} 堂课</span> : null}
                    {b.partners ? <span><Icon name="users" size={14} />同行：{b.partners}</span> : null}
                  </div>

                  {addr && (
                    <div className="court-addr">
                      <span className="pin">⌖</span>
                      {addr}
                      {mapUrl && (
                        <a className="map-link" href={mapUrl} target="_blank" rel="noopener noreferrer">
                          打开定位 ↗
                        </a>
                      )}
                    </div>
                  )}

                  {!addr && mapUrl && (
                    <div className="court-addr">
                      <span className="pin">⌖</span>
                      <a className="map-link" href={mapUrl} target="_blank" rel="noopener noreferrer">
                        打开球场定位 ↗
                      </a>
                    </div>
                  )}

                  {b.notes && <div className="court-notes">{b.notes}</div>}
                </div>

                <div className="court-side">
                  <div className="court-cost">{num(b.cost) === 0 ? '免费' : money(b.cost)}</div>
                  <div className="card-actions">
                    <Tooltip title="编辑" arrow placement="top">
                      <IconButton size="small" onClick={() => openModal({ kind: 'booking', id: b.id })} >
                        <Icon name="edit-2" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="删除" arrow placement="top">
                      <IconButton size="small" color="error" onClick={() => onDelete(b.id)}>
                        <Icon name="trash-2" />
                      </IconButton>
                    </Tooltip>
                  </div>
                </div>
              </article>
            )
          })
        )}
      </div>
    </section>
  )
}
