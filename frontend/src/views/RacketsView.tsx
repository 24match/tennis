import { usePagination } from '../hooks/usePagination'
import { Icon } from '../components/ui/Icon'
import { BrandLogo } from '../components/ui/BrandLogo'
import { type CSSProperties } from 'react'
import { SectionHead } from '../components/SectionHead'
import { SearchInput, Toolbar } from '../components/Toolbar'
import { EmptyBox } from '../components/ui/EmptyBox'
import { Tag } from '../components/ui/Tag'
import { useAppStore } from '../store/useAppStore'
import { fmtDate, money, sumCost } from '../utils/format'
import { Button, IconButton, Tooltip } from '@mui/material'
import { askConfirm } from '../store/useConfirmStore'

export function RacketsView() {
  const categories = useAppStore((s) => s.data.metrics?.categories) ?? []
  const all = useAppStore((s) => s.data.me?.role === 'super' ? s.data.summary?.familyTotals.rackets : s.data.summary?.mine.rackets) ?? 0
  const filters = useAppStore((s) => s.filters)
  const setFilter = useAppStore((s) => s.setFilter)
  const openModal = useAppStore((s) => s.openModal)
  const removeRecord = useAppStore((s) => s.removeRecord)
  const q = filters.racket.trim().toLowerCase()
  const { listRef, list, total, status, pager } = usePagination('rackets', { q })

  const onDelete = async (id: string) => {
    if (!(await askConfirm('确定删除这笔装备花费吗？', { title: '确认操作', destructive: true }))) return
    await removeRecord('rackets', id)
  }

  return (
    <section className="view">
      <SectionHead
        view="rackets"
        action={
          <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'racket' })}>
            记一笔装备花费
          </Button>
        }
      />

      <div className="equipment-summary">
        <div>
          <span>累计装备花费 · {all} 件</span>
          <strong>{money(sumCost(categories.map((c) => c.total)))}</strong>
        </div>
        {categories.map(({ name, total }) => (
          <div key={name}>
            <span>{name}</span>
            <strong>{money(total)}</strong>
          </div>
        ))}
      </div>

      <Toolbar count={`共 ${total} / ${all} 件`}>
        <SearchInput
          id="racketSearch"
          value={filters.racket}
          onChange={(v) => setFilter('racket', v)}
          placeholder="搜索类别、品牌、名称、渠道…"
        />
      </Toolbar>

      <div ref={listRef} className="card-list" id="racketList">
        {status || (list.length === 0 ? (
          <EmptyBox
            title={q ? '没有匹配的装备' : '还没有装备记录'}
            desc={q ? '换个关键词试试。' : '记下第一件装备的购买日期和价格。'}
            action={
              !q && (
                <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'racket' })}>
                  记一笔装备花费
                </Button>
              )
            }
          />
        ) : (
          list.map((r) => (
            <article
              className="court-card"
              key={r.id}
              style={{ '--type-color': '#b18b3f' } as CSSProperties}
            >
              <div className="equipment-info">
                <BrandLogo name={r.brand} />
                <div>
                  <div className="court-title">
                    <Tag tone="grass">{r.category || '网球拍'}</Tag>
                    {[r.brand, r.model].filter(Boolean).join(' ')}
                  </div>
                  <div className="court-meta">
                    <span><Icon name="calendar" size={14} />购入 {fmtDate(r.buyDate)}</span>
                    {r.shop ? <span>渠道：{r.shop}</span> : null}
                    {r.strings ? <span>线：{r.strings}</span> : null}
                  </div>
                  {r.notes && <div className="court-notes">{r.notes}</div>}
                </div>
              </div>

              <div className="court-side">
                <div className="court-cost">{money(r.cost)}</div>
                <div className="card-actions">
                  <Tooltip title="编辑" arrow placement="top">
                    <IconButton size="small" onClick={() => openModal({ kind: 'racket', id: r.id, racket: r })} >
                      <Icon name="edit-2" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="删除" arrow placement="top">
                    <IconButton size="small" color="error" onClick={() => onDelete(r.id)}>
                      <Icon name="trash-2" />
                    </IconButton>
                  </Tooltip>
                </div>
              </div>
            </article>
          ))
        ))}
      </div>
      {pager}
    </section>
  )
}
