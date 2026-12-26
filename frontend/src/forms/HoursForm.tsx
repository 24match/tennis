import { useMemo, useState } from 'react'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { TextArea, TextInput } from '../components/ui/fields'
import { useAppStore } from '../store/useAppStore'
import { fmtHours, num } from '../utils/format'
import { Button, TextField } from '@mui/material'

export function HoursForm({ id }: { id?: string }) {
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
  const [totalHours, setTotalHours] = useState(String(acc.totalHours != null ? acc.totalHours : 0))
  const [totalCost, setTotalCost] = useState(String(acc.totalCost != null ? acc.totalCost : 0))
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
      totalHours: num(totalHours),
      totalCost: num(totalCost),
      note: note.trim(),
    })
  }

  return (
    <Modal
      title={id ? '编辑教练学时' : '添加教练学时'}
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

        <TextInput
          label="购买总学时（小时）"
          name="totalHours"
          value={totalHours}
          onChange={setTotalHours}
          type="number"
          min={0}
          step="0.5"
          required
          placeholder="如：20 表示买了 20 小时"
        />

        <TextInput
          label="累计充值金额（元）"
          name="totalCost"
          value={totalCost}
          onChange={setTotalCost}
          type="number"
          min={0}
          step="0.01"
          required
          placeholder="如：3000"
        />

        <TextArea
          label="备注"
          name="note"
          value={note}
          onChange={setNote}
          placeholder="如：2026 春季 20 节课包、有效期等"
        />
      </div>

      <p className="hint">
        一个教练对应一个学时账户。充值金额会计入总花费，记课时按该教练名下的课程时长自动扣减；体验课始终不扣。当前已消耗{' '}
        <b>{fmtHours(acc.usedHours)}</b> 小时，剩余 <b>{fmtHours(acc.remainingHours)}</b> 小时。
      </p>
    </Modal>
  )
}
