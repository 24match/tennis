import { usePagination } from '../hooks/usePagination'
import { Icon } from '../components/ui/Icon'
import { SectionHead } from '../components/SectionHead'
import { EmptyBox } from '../components/ui/EmptyBox'
import { Tag } from '../components/ui/Tag'
import { useAppStore } from '../store/useAppStore'
import { fmtHours, lessonsLeft, money, num } from '../utils/format'
import type { CoachHourAccount } from '../types'
import { Button, LinearProgress } from '@mui/material'
import { tokens } from '../theme/tokens'
import { askConfirm } from '../store/useConfirmStore'

/** 单个教练的学时账户卡片 */
function HoursCard({ acc, mine }: { acc: CoachHourAccount; mine: boolean }) {
  const openModal = useAppStore((s) => s.openModal)
  const removeHoursAccount = useAppStore((s) => s.removeHoursAccount)

  const canManage = useAppStore((s) => mine || s.data.me?.role === 'super')
  const total = num(acc.totalHours)
  const gifted = (acc.recharges ?? []).reduce((sum, r) => sum + Math.round(num(r.giftHours) * 100), 0) / 100
  const used = num(acc.usedHours)
  const left = num(acc.remainingHours)
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0
  const over = used > total
  const leftCls = over ? 'over' : left <= 2 ? 'low' : 'ok'
  const leftLabel = over ? '已超出' : '还能上'
  const leftVal = over ? fmtHours(used - total) + ' 小时' : fmtHours(left) + ' 小时'

  const remain = lessonsLeft(acc)
  const est = !over && remain ? `按每堂 ${fmtHours(used / acc.lessonCount)} 小时估算，约还能上 ${remain} 节课` : ''

  const onDelete = async () => {
    if (!(await askConfirm('确定删除这个教练的学时账户及全部充值记录吗？已上的课程记录不受影响。', { title: '确认操作', destructive: true }))) return
    await removeHoursAccount(acc.id)
  }

  return (
    <div className={`hours-card${mine ? ' mine' : ''}`}>
      <div className="hours-top">
        <div>
          <div className="hours-name">
            <Icon name="user" size={19} /> {acc.coach || '未命名教练'}
            {!mine && <span className="hours-owner">{acc.displayName || '家庭成员'}</span>}
            {mine && (
              <>
                {' '}
                <span className="hours-self">我的</span>
              </>
            )}
          </div>
          <div className="hours-sub">
            {acc.lessonCount
              ? `已上 ${acc.lessonCount} 堂课 · 累计消耗 ${fmtHours(used)} 小时`
              : '还没有计入学时的课程'}
            {acc.note ? ' · ' + acc.note : ''}
          </div>
        </div>
        <div className={`hours-remain ${leftCls}`}>
          <span><Icon name={left <= 2 ? 'alert-circle' : 'clock'} size={14} />{leftLabel}</span>
          <b>{leftVal}</b>
        </div>
      </div>

      <LinearProgress
        variant="determinate"
        value={pct}
        aria-label={`${acc.coach || '教练'}学时消耗进度`}
        sx={{
          height: 5,
          my: 1.5,
          '& .MuiLinearProgress-bar': {
            backgroundColor: over ? tokens.red : left <= 2 ? tokens.gold : tokens.grass,
          },
        }}
      />

      <div className="hours-figures">
        <span>
          总学时 <b>{fmtHours(total)} h</b>
          {gifted > 0 && <>（含赠送 {fmtHours(gifted)} h）</>}
        </span>
        <span>
          已消耗 <b>{fmtHours(used)} h</b>
        </span>
        <span>
          剩余 <b>{fmtHours(left)} h</b>
        </span>
        {canManage && <span><Icon name="credit-card" size={14} />累计充值 <b>{money(acc.totalCost)}</b></span>}
      </div>

      {est && <p className="hours-est">{est}</p>}

      {!!acc.recharges?.length && (
        <div className="recharge-history">
          <b><Icon name="list" size={15} />充值记录 · {acc.recharges.length} 笔</b>
          {[...acc.recharges].sort((a, b) => b.at.localeCompare(a.at)).map((r, i) => (
            <div className="recharge-entry" key={i}>
              <div>{r.at ? <time dateTime={r.at.slice(0, 10)}>{r.at.slice(0, 10)}</time> : <Tag>待补日期</Tag>}</div>
              <div className="recharge-hours">
                <span>
                  {r.hours == null && acc.recharges?.length !== 1
                    ? '待补学时'
                    : `购买 ${fmtHours(r.hours ?? acc.totalHours)} 小时`}
                </span>
                {num(r.giftHours) > 0 && (
                  <span className="recharge-gift">
                    <b><Icon name="gift" size={14} />赠送 {fmtHours(r.giftHours)} 小时</b>
                    场地费自付
                  </span>
                )}
              </div>
              <strong>{money(r.amount)}</strong>
            </div>
          ))}
        </div>
      )}

      {canManage && <div className="card-actions hours-edit">
        <Button startIcon={<Icon name="plus-circle" />} variant="contained" size="small" onClick={() => openModal({ kind: 'hours', id: acc.id, account: acc, addRecharge: true })}>
          充值
        </Button>
        <Button startIcon={<Icon name="edit-2" />} variant="outlined" size="small" onClick={() => openModal({ kind: 'hours', id: acc.id, account: acc })}>
          编辑
        </Button>
        <Button startIcon={<Icon name="trash-2" />} variant="outlined" size="small" color="error" onClick={onDelete}>
          删除
        </Button>
      </div>}
    </div>
  )
}

export function HoursView() {
  const accounts = useAppStore((s) => s.data.metrics?.accounts) ?? []
  const me = useAppStore((s) => s.data.me)
  const openModal = useAppStore((s) => s.openModal)

  const { listRef, list, total, status, pager } = usePagination('hours')
  const mine = accounts.filter((a) => a.userId === me?.id)
  const others = accounts.filter((a) => a.userId !== me?.id)
  const pageMine = list.filter((a) => a.userId === me?.id)
  const pageOthers = list.filter((a) => a.userId !== me?.id)

  return (
    <section className="view">
      <SectionHead
        view="hours"
        action={
          <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'hours', id: '' })}>
            添加教练学时
          </Button>
        }
      />

      <div ref={listRef} id="hoursBody">
        {status || (pageMine.length > 0 ? (
          <>
            <div className="hours-family-head">
              <h3>我的教练学时</h3>
              <Tag>{mine.length} 个教练</Tag>
            </div>
            {pageMine.map((a) => (
              <HoursCard key={a.id} acc={a} mine />
            ))}
          </>
        ) : !total && (
          <EmptyBox
            title="还没有教练学时账户"
            desc="点右上角「添加教练学时」，按教练建立账户并填写购买的总学时。"
            action={
              <Button startIcon={<Icon name="plus" />} variant="contained" onClick={() => openModal({ kind: 'hours', id: '' })}>
                添加教练学时
              </Button>
            }
          />
        ))}

        {!status && pageOthers.length > 0 && (
          <>
            <div className="hours-family-head">
              <h3>家庭成员学时</h3>
              <Tag>{others.length} 个账户</Tag>
            </div>
            {pageOthers.map((a) => (
              <HoursCard key={a.id} acc={a} mine={false} />
            ))}
          </>
        )}

        <p className="hint" style={{ margin: '16px 0 0' }}>
          记课时可选择自己或家人的学时账户。只有选中的账户会扣减学时，体验课、自主练习和未勾选「计入报班学时」的课程不扣减。
        </p>
      </div>
      {pager}
    </section>
  )
}
