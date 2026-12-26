import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import { useMemo, type CSSProperties } from 'react'
import { SectionHead } from '../components/SectionHead'
import { SearchInput, Toolbar } from '../components/Toolbar'
import { EmptyBox } from '../components/ui/EmptyBox'
import { useCosts } from '../hooks/useDerived'
import { useAppStore } from '../store/useAppStore'
import { fmtDate, money } from '../utils/format'
import { Button, IconButton, Tooltip } from '@mui/material'
import { askConfirm } from '../store/useConfirmStore'

export function RacketsView() {
  const rackets = useAppStore((s) => s.data.rackets)
  const bookings = useAppStore((s) => s.data.bookings)
  const me = useAppStore((s) => s.data.me)
  const hours = useAppStore((s) => s.data.hours)
  const filters = useAppStore((s) => s.filters)
  const setFilter = useAppStore((s) => s.setFilter)
  const openModal = useAppStore((s) => s.openModal)
  const removeRecord = useAppStore((s) => s.removeRecord)
  const { bookingCost, hoursCost, racketCost, totalSpend } = useCosts()
  const accountCount = me?.role === 'super' ? hours?.family.length || 0 : hours?.mine.length || 0

  const q = filters.racket.trim().toLowerCase()

  const list = useMemo(
    () =>
      [...rackets]
        .sort((a, b) => (b.buyDate || '').localeCompare(a.buyDate || ''))
        .filter((r) => !q || [r.brand, r.model, r.shop, r.notes, r.strings].join(' ').toLowerCase().includes(q)),
    [rackets, q],
  )

  const onDelete = async (id: string) => {
    if (!(await askConfirm('确定从数据库删除这支球拍的记录吗？', { title: '确认操作', destructive: true }))) return
    await removeRecord('rackets', id)
  }

  return (
    <section className="view">
      <SectionHead
        view="rackets"
        action={
          <Button variant="contained" onClick={() => openModal({ kind: 'racket' })}>
            ＋ 记一支球拍
          </Button>
        }
      />

      <div id="expenseSummary">
        <div className="court-summary">
          <div className="court-type-stat">
            <span className="type-icon" style={{ color: '#2e7a4f' }}>
              ⌁
            </span>
            <span>
              <b>{money(bookingCost)}</b>
              <span>订场花费 · {bookings.length} 次</span>
            </span>
          </div>
          <div className="court-type-stat">
            <span className="type-icon" style={{ color: '#4a2b4f' }}>
              ✎
            </span>
            <span>
              <b>{money(hoursCost)}</b>
              <span>学时充值 · {accountCount} 个账户</span>
            </span>
          </div>
          <div className="court-type-stat">
            <span className="type-icon" style={{ color: '#b18b3f' }}>
              ◎
            </span>
            <span>
              <b>{money(racketCost)}</b>
              <span>球拍投入 · {rackets.length} 支</span>
            </span>
          </div>
          <div
            className="court-type-stat"
            style={{ borderColor: 'var(--gold)', background: '#fbf7e9' } as CSSProperties}
          >
            <span className="type-icon" style={{ color: 'var(--gold)' }}>
              ∑
            </span>
            <span>
              <b style={{ color: 'var(--gold)' }}>{money(totalSpend)}</b>
              <span>累计总花费</span>
            </span>
          </div>
        </div>
      </div>

      <Toolbar count={`共 ${list.length} / ${rackets.length} 支`}>
        <SearchInput
          id="racketSearch"
          value={filters.racket}
          onChange={(v) => setFilter('racket', v)}
          placeholder="搜索品牌、型号、渠道…"
        />
      </Toolbar>

      <div className="card-list" id="racketList">
        {list.length === 0 ? (
          <EmptyBox
            title={q ? '没有匹配的球拍' : '还没有球拍记录'}
            desc={q ? '换个关键词试试。' : '记下买过的球拍、价格与渠道，花费会自动计入总统计。'}
            action={
              !q && (
                <Button variant="contained" onClick={() => openModal({ kind: 'racket' })}>
                  ＋ 记一支球拍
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
              <div>
                <div className="court-title">
                  {[r.brand, r.model].filter(Boolean).join(' ') || '未命名球拍'}
                </div>
                <div className="court-meta">
                  <span>购入 {fmtDate(r.buyDate)}</span>
                  {r.shop ? <span>渠道：{r.shop}</span> : null}
                  {r.strings ? <span>线：{r.strings}</span> : null}
                </div>
                {r.notes && <div className="court-notes">{r.notes}</div>}
              </div>

              <div className="court-side">
                <div className="court-cost">{money(r.cost)}</div>
                <div className="card-actions">
                  <Tooltip title="编辑" arrow placement="top">
                    <IconButton size="small" onClick={() => openModal({ kind: 'racket', id: r.id })} >
                      <EditOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="删除" arrow placement="top">
                    <IconButton size="small" color="error" onClick={() => onDelete(r.id)}>
                      <CloseRoundedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  )
}
