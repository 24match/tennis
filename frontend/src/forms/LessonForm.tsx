import { Icon } from '../components/ui/Icon'
import { useMemo, useState } from 'react'
import { Button, Checkbox, FormControlLabel, IconButton, TextField, ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { SelectInput, TextArea, TextInput } from '../components/ui/fields'
import { LEVELS, LESSON_KINDS } from '../constants'
import { tokens } from '../theme/tokens'
import { useAppStore } from '../store/useAppStore'
import type { Lesson, LessonSkill } from '../types'
import { fmtDate, num, sortedBookings, todayStr } from '../utils/format'

interface SkillRowState {
  skillId: string
  level: number
  note: string
}

export function LessonForm({ id }: { id?: string }) {
  const lessons = useAppStore((s) => s.data.lessons)
  const bookings = useAppStore((s) => s.data.bookings)
  const hours = useAppStore((s) => s.data.hours)
  const skills = useAppStore((s) => s.data.skills)
  const closeModal = useAppStore((s) => s.closeModal)
  const saveLesson = useAppStore((s) => s.saveLesson)

  const existing = id ? lessons.find((x) => x.id === id) : undefined

  const [date, setDate] = useState(existing?.date ?? todayStr())
  const [time, setTime] = useState(existing?.time ?? '')
  const [kind, setKind] = useState(existing?.kind ?? '私教课')
  const familyView = useAppStore((s) => s.familyView)
  const me = useAppStore((s) => s.data.me)
  const familyId = existing?.familyId || me?.familyId || familyView
  const accounts = (hours?.family ?? []).filter((a) => a.familyId === familyId)
  const [accountId, setAccountId] = useState(() => {
    if (!existing) return hours?.mine.length === 1 && hours.mine[0].familyId === familyId ? hours.mine[0].id : ''
    if (existing.hoursAccountId) return existing.hoursAccountId
    const match = accounts.find((a) => a.userId === existing.userId && a.coach.trim() === existing.coach.trim())
    return match?.id ?? (existing.coach ? 'legacy' : '')
  })
  const selected = accounts.find((a) => a.id === accountId)
  const [duration, setDuration] = useState(String(existing?.duration ?? 60))
  const [bookingId, setBookingId] = useState(existing?.bookingId ?? '')
  const [countHours, setCountHours] = useState(
    existing ? existing.countHours !== false && existing.kind !== '体验课' : true,
  )
  const [mood, setMood] = useState(num(existing?.mood) || 3)
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [nextFocus, setNextFocus] = useState(existing?.nextFocus ?? '')

  const [rows, setRows] = useState<SkillRowState[]>(() => {
    if (existing?.skills?.length) {
      return existing.skills.map((s) => ({
        skillId: s.skillId,
        level: s.level,
        note: s.note,
      }))
    }
    // 新建时给一行空白，方便直接打分
    return skills.length ? [{ skillId: skills[0].id, level: 2, note: '' }] : []
  })

  // 体验课强制不计学时
  const isTrial = kind === '体验课'
  const isSelfPractice = kind === '自主练习'
  const effectiveCountHours = isTrial || isSelfPractice ? false : countHours

  const coachOptions = [
    { v: '', t: effectiveCountHours ? '请选择学时账户' : '自主练习 / 不计入学时' },
    ...accounts.map((a) => ({ v: a.id, t: `${a.displayName || '家庭成员'} - ${a.coach}` })),
  ]
  if (existing && accountId && !selected) {
    coachOptions.push({ v: accountId, t: `${existing.coach}（历史记录）` })
  }

  const bookingOptions = useMemo(
    () => [
      { v: '', t: '不关联场地' },
      ...sortedBookings(bookings).map((b) => ({ v: b.id, t: `${fmtDate(b.date)} · ${b.name}` })),
    ],
    [bookings],
  )

  const updateRow = (i: number, patch: Partial<SkillRowState>) => {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)))
  }

  const onSubmit = async () => {
    const list: LessonSkill[] = rows
      .map((r) => {
        const sk = skills.find((s) => s.id === r.skillId)
        return { skillId: r.skillId, name: sk ? sk.name : '', level: num(r.level), note: r.note.trim() }
      })
      .filter((r) => r.name)

    const rec: Lesson = {
      id: existing?.id ?? '',
      date,
      time,
      kind,
      coach: selected?.coach ?? (accountId ? existing?.coach ?? '' : ''),
      hoursAccountId: selected?.id ?? (accountId ? existing?.hoursAccountId : undefined),
      duration: num(duration),
      // 课程费用改由学时账户的累计充值金额统计，保留字段以兼容旧数据。
      cost: 0,
      bookingId,
      mood: mood || 3,
      notes: notes.trim(),
      nextFocus: nextFocus.trim(),
      skills: list,
      countHours: effectiveCountHours,
      createdAt: new Date().toISOString(),
    }
    await saveLesson(rec, id)
  }

  return (
    <Modal
      title={existing ? '编辑课程记录' : '记一堂课'}
      eyebrow={existing ? 'EDIT LESSON' : 'NEW LESSON'}
      onClose={closeModal}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="outlined" type="button" onClick={closeModal}>
            取消
          </Button>
          <SubmitButton>
            {existing ? '保存修改' : '记下这堂课'}
          </SubmitButton>
        </>
      }
    >
      <div className="form-grid">
        <TextInput label="上课日期" name="date" value={date} onChange={setDate} type="date" required />
        <TextInput label="开始时间" name="time" value={time} onChange={setTime} type="time" />
        <SelectInput
          label="课程类型"
          name="kind"
          value={kind}
          onChange={setKind}
          options={LESSON_KINDS}
        />
        <SelectInput
          label="教练"
          name="coach"
          value={accountId}
          onChange={setAccountId}
          options={coachOptions}
          required={effectiveCountHours}
        />
        <TextInput
          label="时长（分钟）"
          name="duration"
          value={duration}
          onChange={setDuration}
          type="number"
          min={0}
        />
        <SelectInput
          label="关联场地"
          name="bookingId"
          value={bookingId}
          onChange={setBookingId}
          options={bookingOptions}
        />

        <div className="full" style={{ paddingTop: 2 }}>
          <FormControlLabel
            sx={{ m: 0, alignItems: 'flex-start' }}
            control={
              <Checkbox
                checked={effectiveCountHours}
                disabled={isTrial || isSelfPractice}
                size="small"
                onChange={(e) => setCountHours(e.target.checked)}
              />
            }
            label={
              <span style={{ fontSize: 12, color: tokens.inkSoft, lineHeight: 1.6 }}>
                计入报班学时（按本课时长扣减所选成员的学时，体验课与自主练习不扣）
              </span>
            }
          />
        </div>
      </div>

      {effectiveCountHours && accounts.length === 0 && (
        <p className="hint" style={{ color: 'var(--red)' }}>
          {familyId ? '本家庭还没有学时账户，请先到「学时账户」页添加。' : '请先选择家庭。'}
        </p>
      )}

      <div className="form-section">
        <span>本次练习的技术大类与掌握度</span>
        <Button startIcon={<Icon name="plus" />} variant="outlined" size="small" type="button" onClick={() => setRows((p) => [...p, { skillId: skills[0]?.id ?? '', level: 2, note: '' }])} >
          添加大类
        </Button>
      </div>

      <div id="skillRows">
        {rows.map((r, i) => (
          <div className="skill-row" data-row key={i}>
            <SelectInput
              label="大类"
              name={`skill-${i}`}
              value={r.skillId}
              onChange={(v) => updateRow(i, { skillId: v })}
              options={skills.map((s) => ({ v: s.id, t: s.name }))}
            />
            <SelectInput
              label="掌握度"
              name={`level-${i}`}
              value={r.level}
              onChange={(v) => updateRow(i, { level: num(v) })}
              options={LEVELS.map((l) => ({ v: l.v, t: l.label }))}
            />
            <TextField
              label="心得"
              placeholder="这个大类的心得"
              value={r.note}
              onChange={(e) => updateRow(i, { note: e.target.value })}
            />
            <Tooltip title="移除" arrow placement="top">
              <IconButton
                size="small"
                color="error"
                aria-label="移除这一行"
                onClick={() => setRows((p) => p.filter((_, idx) => idx !== i))}
                >
                <Icon name="x" size={18} />
              </IconButton>
            </Tooltip>
          </div>
        ))}
      </div>

      <p className="hint">
        掌握度：初识 → 分解 → 连贯 → 对抗 → 实战。同一个大类可在不同课程里反复打分，进度取历史最高。
      </p>

      <div className="form-section">
        <span>课堂小结</span>
      </div>

      <div className="form-grid">
        <div className="full">
          <div
            style={{
              fontSize: 11.5,
              color: tokens.inkSoft,
              marginBottom: 6,
              fontWeight: 600,
              letterSpacing: '.04em',
            }}
          >
            今天的整体状态
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={mood}
              aria-label="今天的整体状态"
              onChange={(_, v: number | null) => v && setMood(v)}
              sx={{
                '& .MuiToggleButtonGroup-grouped': {
                  width: 30,
                  height: 30,
                  minWidth: 0,
                  p: 0,
                  ml: '8px',
                  borderRadius: '50%',
                  border: `1px solid ${tokens.line}`,
                  fontSize: '12px',
                  '&:first-of-type': { ml: 0 },
                },
              }}
            >
              {[1, 2, 3, 4, 5].map((v) => (
                <ToggleButton key={v} value={v} aria-label={`${v} 分`}>
                  {v}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <span style={{ fontSize: 11, color: tokens.inkSoft }}>{mood} / 5</span>
          </div>
          <input type="hidden" name="mood" value={mood} />
        </div>

        <TextArea
          label="课堂笔记"
          name="notes"
          value={notes}
          onChange={setNotes}
          placeholder="今天练了什么、哪里卡住了、教练提了什么要点…"
        />
        <TextArea
          label="下次重点"
          name="nextFocus"
          value={nextFocus}
          onChange={setNextFocus}
          placeholder="下堂课最想解决的一件事"
        />
      </div>

      {skills.length === 0 && (
        <p className="hint" style={{ color: 'var(--red)' }}>
          还没有技术大类可打分，请先到「动作进度」页添加一个大类。
        </p>
      )}
    </Modal>
  )
}
