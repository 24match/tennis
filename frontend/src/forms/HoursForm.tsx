import { useMemo, useState } from 'react'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { TextArea, TextInput } from '../components/ui/fields'
import { useAppStore } from '../store/useAppStore'
import { fmtHours, money, num, sumCost, todayStr, uid } from '../utils/format'
import { Button, TextField } from '@mui/material'

function newRecharge() {
  return { key: uid(), at: todayStr(), amount: '', hours: '', legacy: false, missingHours: false }
}

export function HoursForm({ id, addRecharge }: { id?: string; addRecharge?: boolean }) {
  const lessons = useAppStore((s) => s.data.lessons)
  const hours = useAppStore((s) => s.data.hours)
  const closeModal = useAppStore((s) => s.closeModal)
  const saveHoursAccount = useAppStore((s) => s.saveHoursAccount)

  const all = useMemo(
    () => [...(hours?.family || []), ...(hours?.mine || [])],
    [hours],
  )
  const acc = (id ? all.find((a) => a.id === id) : null) || ({} as (typeof all)[number])

  const [coach, setCoach] = useState(acc.coach || '')
  const needsSplit = (acc.recharges?.length ?? 0) > 1 && acc.recharges?.some((r) => r.hours == null)
  const [rows, setRows] = useState(() => {
    const saved = (acc.recharges || []).map((r) => ({
      key: uid(), at: r.at.slice(0, 10), amount: String(r.amount), legacy: !r.at,
      missingHours: !!needsSplit && r.hours == null,
      hours: String(r.hours ?? (needsSplit ? '' : acc.totalHours)),
    }))
    if (!saved.length && acc.totalHours > 0) {
      saved.push({ key: uid(), at: '', amount: '0', hours: String(acc.totalHours), legacy: true, missingHours: false })
    }
    return addRecharge || !id ? [newRecharge(), ...saved] : saved
  })
  const pending = rows.some((r) => r.missingHours && !r.hours)
  const totalHours = rows.reduce((n, r) => {
    if (pending && r.missingHours) return n
    return n + Math.round(num(r.hours) * 100)
  }, pending ? Math.round(acc.totalHours * 100) : 0) / 100
  const remaining = totalHours - num(acc.usedHours)
  const totalCost = sumCost(rows.map((r) => r.amount))
  const update = (key: string, patch: { at?: string; amount?: string; hours?: string }) =>
    setRows((prev) => prev.map((r) => r.key === key ? { ...r, ...patch } : r))
  const [note, setNote] = useState(acc.note || '')

  /** 已知教练名：来自课程记录与已有学时账户 */
  const coachOpts = useMemo(() => {
    const set = new Set<string>()
    lessons.forEach((l) => {
      const c = (l.coach || '').trim()
      if (c && c !== '自主') set.add(c)
    })
    ;(hours?.family || []).forEach((a) => {
      if (a.coach) set.add(a.coach)
    })
    return [...set]
  }, [lessons, hours])

  const onSubmit = async () => {
    await saveHoursAccount({
      id: id || '',
      userId: acc.userId || '',
      coach: coach.trim(),
      totalHours,
      totalCost,
      revision: acc.revision,
      recharges: rows.map((r) => ({ at: r.at, amount: num(r.amount), hours: num(r.hours) })),
      note: note.trim(),
    })
  }

  return (
    <Modal
      title={addRecharge ? '新增充值' : id ? '编辑教练学时' : '添加教练学时'}
      eyebrow="CLASS HOURS"
      onClose={closeModal}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="outlined" type="button" onClick={closeModal}>
            取消
          </Button>
          <SubmitButton>
            保存
          </SubmitButton>
        </>
      }
    >
      <div className="form-grid">
        <TextField
          label="教练"
          name="coach"
          value={coach}
          placeholder="如：王教练"
          required
          autoComplete="off"
          onChange={(e) => setCoach(e.target.value)}
          slotProps={{
            htmlInput: coachOpts.length ? { list: 'coachList' } : undefined,
          }}
        />
        {coachOpts.length > 0 && (
          <datalist id="coachList">
            {coachOpts.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        )}

        <TextField
          label="购买总学时（小时）"
          name="totalHours"
          value={fmtHours(totalHours)}
          slotProps={{ input: { readOnly: true } }}
          helperText={pending ? '补齐前沿用原账户学时' : '按每笔购买学时自动合计'}
        />

        <div className="full">
          <div className="recharge-heading">
            <strong>累计充值 {money(totalCost)}</strong>
            <Button type="button" size="small" onClick={() => setRows([newRecharge(), ...rows])}>
              ＋ 添加一笔
            </Button>
          </div>
          {needsSplit && (
            <p className="hint">原账户共 {fmtHours(acc.totalHours)} 小时，请为历史充值补填各自的学时，并核对合计。</p>
          )}
          {rows.some((r) => r.legacy && !r.at) && (
            <p className="hint">历史记录可补填日期。若包含多笔充值，请拆分录入并核对金额和学时。</p>
          )}
          {rows.map((row, i) => (
            <div key={row.key} className="recharge-row">
              <TextField
                label={row.legacy && !row.at ? '充值日期（待补）' : '充值日期'}
                name={`rechargeAt-${i}`}
                type="date"
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: '9999-12-31' } }}
                value={row.at}
                required={!row.legacy}
                onChange={(e) => update(row.key, { at: e.target.value })}
              />
              <TextInput
                label="充值金额（元）"
                name={`rechargeAmount-${i}`}
                value={row.amount}
                onChange={(amount) => update(row.key, { amount })}
                type="number"
                min={0}
                step="0.01"
                required
                placeholder="赠课填 0"
              />
              <TextInput
                label="购买学时（小时）"
                name={`rechargeHours-${i}`}
                value={row.hours}
                onChange={(hours) => update(row.key, { hours })}
                type="number"
                min={0}
                step="0.01"
                required
                placeholder="含赠送学时"
              />
              <Button type="button" color="error" size="small" onClick={() => setRows(rows.filter((r) => r.key !== row.key))}>
                移除
              </Button>
            </div>
          ))}
        </div>

        <TextArea
          label="备注"
          name="note"
          value={note}
          onChange={setNote}
          placeholder="如：2026 春季 20 节课包、有效期等"
        />
      </div>

      <p className="hint">
        充值按填写的日期计入总览。当前已消耗{' '}
        <b>{fmtHours(acc.usedHours)}</b> 小时，{remaining < 0 ? '已超出' : '剩余'} <b>{fmtHours(Math.abs(remaining))}</b> 小时。
      </p>
    </Modal>
  )
}
