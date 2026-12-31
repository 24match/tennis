import { Icon } from '../components/ui/Icon'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Autocomplete,
  Button,
  Checkbox,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Menu,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
} from '@mui/material'
import { fetchFamilyUsers, type FamilyUser } from '../api/client'
import { HintBox } from '../components/ui/HintBox'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { SelectInput, TextArea, TextInput } from '../components/ui/fields'
import { COURT_TYPES, LEVELS, LESSON_KINDS, SURFACES } from '../constants'
import { askConfirm } from '../store/useConfirmStore'
import { useAppStore } from '../store/useAppStore'
import { tokens } from '../theme/tokens'
import type { Booking, Lesson, LessonSkill } from '../types'
import { fmtDate, fmtHours, num, sortedBookings, splitSlot, todayStr } from '../utils/format'

interface SkillRowState {
  skillId: string
  level: number
  note: string
}

/** 最近使用过的场地（按名称去重），用于输入框的下拉提示与整档带出 */
function useRecentVenues() {
  const bookings = useAppStore((s) => s.data.bookings)
  return useMemo(() => {
    const seen = new Set<string>()
    const out: Booking[] = []
    sortedBookings(bookings).forEach((b) => {
      const n = (b.name || '').trim()
      if (n && !seen.has(n)) {
        seen.add(n)
        out.push(b)
      }
    })
    return out
  }, [bookings])
}

/**
 * 合并录入弹窗：一次记录「场地 + 课程」。
 * - 类型选「自主练习」时只写入场地记录，不进入课程手记；
 * - 其他课程类型同时写入场地记录（自动关联 bookingId）与课程手记；
 * - 场地不再录入城市 / 详细地址 / 球场定位链接，编辑历史记录时这些字段原样保留。
 *
 * 入口约定沿用原来的 modal kind：kind='lesson' 从课程手记 / 总览进入，
 * kind='booking' 从场地记录 / 打球统计进入，带 id 表示编辑对应记录。
 */
export function SessionForm({ source, id }: { source: 'lesson' | 'booking'; id?: string }) {
  const lessons = useAppStore((s) => s.data.lessons)
  const bookings = useAppStore((s) => s.data.bookings)
  const hours = useAppStore((s) => s.data.hours)
  const skills = useAppStore((s) => s.data.skills)
  const me = useAppStore((s) => s.data.me)
  const familyView = useAppStore((s) => s.familyView)
  const closeModal = useAppStore((s) => s.closeModal)
  const saveSession = useAppStore((s) => s.saveSession)
  const showToast = useAppStore((s) => s.showToast)

  const venues = useRecentVenues()
  const latestVenue = venues[0]

  const existingLesson = source === 'lesson' && id ? lessons.find((x) => x.id === id) : undefined
  const editingBooking = source === 'booking' && id ? bookings.find((x) => x.id === id) : undefined
  const linkedLesson = editingBooking ? lessons.find((x) => x.bookingId === editingBooking.id) : undefined
  const lesson = existingLesson ?? linkedLesson
  const existingBooking =
    editingBooking ??
    (existingLesson?.bookingId ? bookings.find((x) => x.id === existingLesson.bookingId) : undefined)
  const editing = Boolean(lesson || existingBooking)

  const [kind, setKind] = useState(lesson?.kind ?? (source === 'booking' ? '自主练习' : '私教课'))
  // 只有私教课 / 团课录入课程信息；其余类型只写场地记录
  const showLesson = kind === '私教课' || kind === '团课'
  const defaultType = showLesson ? 'indoor' : 'outdoor'
  const [date, setDate] = useState(lesson?.date ?? existingBooking?.date ?? todayStr())
  const [slotStart, setSlotStart] = useState(
    () => splitSlot(existingBooking?.timeSlot)[0] || lesson?.time || '',
  )
  const [slotEnd, setSlotEnd] = useState(() => splitSlot(existingBooking?.timeSlot)[1])
  const [duration, setDuration] = useState(String(lesson?.duration ?? existingBooking?.duration ?? 60))

  // 新建时带出最近一次用过的场地；编辑历史课程（无场地）时留空，避免误关联
  const [name, setName] = useState(
    () => existingBooking?.name ?? (editing ? '' : latestVenue?.name ?? ''),
  )
  const [type, setType] = useState(() => existingBooking?.type ?? defaultType)
  // 已保存的场地分类或用户手动选过之后，切换类型时不再自动覆盖
  const [typeTouched, setTypeTouched] = useState(Boolean(existingBooking))
  const [surface, setSurface] = useState(
    () => existingBooking?.surface ?? (editing ? '硬地' : latestVenue?.surface ?? '硬地'),
  )
  const [cost, setCost] = useState(
    () => (existingBooking && num(existingBooking.cost) > 0 ? String(existingBooking.cost) : ''),
  )
  const [partners, setPartners] = useState(existingBooking?.partners ?? '')
  // 从下拉选中的同家庭成员 id；编辑时沿用已保存的选择，手输文字只在与成员姓名完全一致时匹配
  const [selectedPartnerId, setSelectedPartnerId] = useState(existingBooking?.partnerUserId ?? '')
  const [familyUsers, setFamilyUsers] = useState<FamilyUser[]>([])
  const [courtNotes, setCourtNotes] = useState(existingBooking?.notes ?? '')
  const [comboOpen, setComboOpen] = useState(false)
  // Menu 需要锚定元素：挂在场地名称输入框（TextField 的根节点）上
  const nameFieldRef = useRef<HTMLDivElement>(null)

  const familyId = lesson?.familyId || me?.familyId || familyView

  // 下拉候选：同家庭的用户（排除自己）
  const partnerOptions = useMemo(
    () =>
      familyUsers
        .filter((u) => u.id !== me?.id)
        .map((u) => ({
          id: u.id,
          label: u.displayName || u.username,
          username: u.username,
        })),
    [familyUsers, me?.id],
  )
  const resolvePartnerByText = (text: string) => {
    const v = text.trim()
    return partnerOptions.find((o) => o.label === v || o.username === v)?.id ?? ''
  }

  useEffect(() => {
    let alive = true
    if (!familyId) {
      setFamilyUsers([])
      return
    }
    fetchFamilyUsers(familyId)
      .then((rows) => {
        if (alive) setFamilyUsers(rows)
      })
      .catch(() => {
        if (alive) setFamilyUsers([])
      })
    return () => {
      alive = false
    }
  }, [familyId])

  const accounts = (hours?.family ?? []).filter((a) => a.familyId === familyId)
  const [accountId, setAccountId] = useState(() => {
    if (!lesson) {
      const mine = (hours?.mine ?? []).filter((a) => a.familyId === familyId)
      return mine.length === 1 ? mine[0].id : ''
    }
    if (lesson.hoursAccountId) return lesson.hoursAccountId
    const match = accounts.find((a) => a.userId === lesson.userId && a.coach.trim() === lesson.coach.trim())
    return match?.id ?? (lesson.coach ? 'legacy' : '')
  })
  const selected = accounts.find((a) => a.id === accountId)
  const [countHours, setCountHours] = useState(
    lesson ? lesson.countHours !== false && lesson.kind !== '体验课' : true,
  )
  const [mood, setMood] = useState(num(lesson?.mood) || 3)
  const [notes, setNotes] = useState(lesson?.notes ?? '')
  const [nextFocus, setNextFocus] = useState(lesson?.nextFocus ?? '')

  const [rows, setRows] = useState<SkillRowState[]>(() => {
    if (lesson?.skills?.length) {
      return lesson.skills.map((s) => ({ skillId: s.skillId, level: s.level, note: s.note }))
    }
    // 新建时给一行空白，方便直接打分
    return skills.length ? [{ skillId: skills[0].id, level: 2, note: '' }] : []
  })

  const effectiveCountHours = countHours
  // 新建记录与自主练习必须填场地；编辑没有关联场地的旧课程时允许留空（只改课程）
  const venueRequired = !showLesson || !lesson || Boolean(existingBooking)

  const coachOptions = [
    { v: '', t: effectiveCountHours ? '请选择学时账户' : '不计入学时' },
    ...accounts.map((a) => ({ v: a.id, t: `${a.displayName || '家庭成员'} - ${a.coach}` })),
  ]
  if (lesson && accountId && !selected) {
    coachOptions.push({ v: accountId, t: `${lesson.coach}（历史记录）` })
  }

  const updateRow = (i: number, patch: Partial<SkillRowState>) => {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)))
  }

  /** 起止时间都填了时，自动算出时长 */
  const syncDuration = (start: string, end: string) => {
    if (!start || !end) return
    const toMin = (v: string) => {
      const p = v.split(':')
      return Number(p[0]) * 60 + Number(p[1])
    }
    const diff = toMin(end) - toMin(start)
    if (diff > 0) setDuration(String(diff))
  }

  /** 手动选择场地分类后固定下来，不再随课程类型切换 */
  const chooseType = (v: string) => {
    setType(v)
    setTypeTouched(true)
  }

  /** 切换类型时，未手动选过场地分类则跟随默认 */
  const onKindChange = (v: string) => {
    setKind(v)
    if (!typeTouched) setType(v === '私教课' || v === '团课' ? 'indoor' : 'outdoor')
  }

  /** 选中历史场地时，把稳定的场地信息一并带出 */
  const pickVenue = (v: Booking) => {
    setName(v.name)
    chooseType(v.type || 'outdoor')
    setSurface(v.surface || '硬地')
    setComboOpen(false)
  }

  const onSubmit = async () => {
    if (venueRequired && !name.trim()) {
      showToast('请填写场地名称', 'info')
      return
    }
    // 课程记录改为非课程类型：确认后只保留场地记录
    if (!showLesson && lesson?.id) {
      const ok = await askConfirm(
        '保存后这条记录只保留在场地记录中，课程手记里的技能打分和笔记会被删除。确定继续吗？',
        { title: '转为场地记录', confirmText: '继续保存', destructive: true },
      )
      if (!ok) return
    }

    const dur = num(duration)
    const timeSlot = slotStart && slotEnd ? `${slotStart}-${slotEnd}` : slotStart || slotEnd || ''
    // 旧课程没有关联场地且未填场地名时不创建场地记录，只保存课程本身
    const booking: Booking | null = name.trim()
      ? {
          id: existingBooking?.id ?? '',
          date,
          name: name.trim(),
          type: type || 'other',
          surface,
          // 位置字段已不再录入：编辑历史记录时保留原值，新建时留空
          city: existingBooking?.city ?? '',
          address: existingBooking?.address ?? '',
          mapUrl: existingBooking?.mapUrl ?? '',
          timeSlot,
          duration: dur,
          cost: num(cost),
          status: existingBooking?.status ?? 'done',
          partners: partners.trim(),
          notes: !showLesson ? courtNotes.trim() : existingBooking?.notes ?? '',
          createdAt: existingBooking?.createdAt || new Date().toISOString(),
          syncedFrom: existingBooking?.syncedFrom ?? '',
          partnerUserId: existingBooking?.partnerUserId ?? '',
        }
      : null

    let lessonRec: Lesson | null = null
    if (showLesson) {
      const list: LessonSkill[] = rows
        .map((r) => {
          const sk = skills.find((s) => s.id === r.skillId)
          return { skillId: r.skillId, name: sk ? sk.name : '', level: num(r.level), note: r.note.trim() }
        })
        .filter((r) => r.name)

      lessonRec = {
        id: lesson?.id ?? '',
        date,
        time: slotStart,
        kind,
        coach: selected?.coach ?? (accountId ? lesson?.coach ?? '' : ''),
        hoursAccountId: selected?.id ?? (accountId ? lesson?.hoursAccountId : undefined),
        duration: dur,
        // 课程费用改由学时账户的累计充值金额统计，保留字段以兼容旧数据。
        cost: 0,
        bookingId: existingBooking?.id ?? '',
        mood: mood || 3,
        notes: notes.trim(),
        nextFocus: nextFocus.trim(),
        skills: list,
        countHours: effectiveCountHours,
        createdAt: lesson?.createdAt || new Date().toISOString(),
      }
    }

    await saveSession({
      booking,
      lesson: lessonRec,
      deleteLessonId: !showLesson && lesson?.id ? lesson.id : undefined,
      partnerUserId:
        booking && !existingBooking?.syncedFrom
          ? selectedPartnerId || resolvePartnerByText(booking.partners) || ''
          : undefined,
    })
  }

  const title = editing
    ? showLesson
      ? '编辑课程记录'
      : '编辑场地记录'
    : showLesson
      ? '记一堂课'
      : '记一次打球'
  const eyebrow = editing
    ? showLesson
      ? 'EDIT LESSON'
      : 'EDIT COURT LOG'
    : showLesson
      ? 'NEW LESSON'
      : 'NEW COURT LOG'

  return (
    <Modal
      title={title}
      eyebrow={eyebrow}
      onClose={closeModal}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="outlined" type="button" onClick={closeModal}>
            取消
          </Button>
          <SubmitButton>
            {editing ? '保存修改' : showLesson ? '记下这堂课' : '保存场地记录'}
          </SubmitButton>
        </>
      }
    >
      <div className="form-grid">
        <SelectInput
          label="类型"
          name="kind"
          value={kind}
          onChange={onKindChange}
          options={LESSON_KINDS}
        />
        <TextInput label="日期" name="date" value={date} onChange={setDate} type="date" required />
        <div className="time-range">
          <TextField
            type="time"
            label="开始"
            name="timeStart"
            value={slotStart}
            slotProps={{ htmlInput: { step: 300 }, inputLabel: { shrink: true } }}
            onChange={(e) => {
              setSlotStart(e.target.value)
              syncDuration(e.target.value, slotEnd)
            }}
            sx={{ flex: 1, minWidth: 0 }}
          />
          <span className="time-sep">–</span>
          <TextField
            type="time"
            label="结束"
            name="timeEnd"
            value={slotEnd}
            slotProps={{ htmlInput: { step: 300 }, inputLabel: { shrink: true } }}
            onChange={(e) => {
              setSlotEnd(e.target.value)
              syncDuration(slotStart, e.target.value)
            }}
            sx={{ flex: 1, minWidth: 0 }}
          />
        </div>
        <TextInput
          label="时长（分钟）"
          name="duration"
          value={duration}
          onChange={setDuration}
          type="number"
          min={0}
          required
        />

        <TextField
          ref={nameFieldRef}
          className="full"
          label="场地名称"
          name="name"
          value={name}
          placeholder="如：体育中心 3 号场"
          required={venueRequired}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    edge="end"
                    aria-label="从历史场地中选择"
                    aria-haspopup="menu"
                    aria-expanded={comboOpen}
                    onClick={() => setComboOpen((v) => !v)}
                  >
                    <Icon name="chevron-down" size={18} />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />
        <Menu
          anchorEl={nameFieldRef.current}
          open={comboOpen}
          onClose={() => setComboOpen(false)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          transformOrigin={{ vertical: 'top', horizontal: 'left' }}
          slotProps={{
            paper: {
              sx: { width: nameFieldRef.current?.clientWidth, minWidth: 240, mt: 0.5 },
            },
          }}
        >
          {venues.length ? (
            venues.map((v) => (
              <MenuItem
                key={v.name}
                onClick={() => pickVenue(v)}
                sx={{ justifyContent: 'space-between', gap: 2 }}
              >
                <span className="combo-name">{v.name}</span>
                <span className="combo-date">{fmtDate(v.date)}</span>
              </MenuItem>
            ))
          ) : (
            <div className="combo-empty">还没有历史场地，直接输入即可</div>
          )}
        </Menu>
        {showLesson && (
          <>
            <SelectInput
              label="教练"
              name="coach"
              value={accountId}
              onChange={setAccountId}
              options={coachOptions}
              required={effectiveCountHours}
            />
            <div className="full" style={{ display: 'flex', alignItems: 'center', minHeight: 38 }}>
              <FormControlLabel
                sx={{
                  m: 0,
                  alignItems: 'center',
                  '& .MuiCheckbox-root': { p: '4px', mr: '2px' },
                  '& .MuiFormControlLabel-label': { lineHeight: 1.6 },
                }}
                control={
                  <Checkbox
                    checked={effectiveCountHours}
                    size="small"
                    onChange={(e) => setCountHours(e.target.checked)}
                  />
                }
                label={
                  <span style={{ fontSize: 12.5, color: tokens.ink, lineHeight: 1.6 }}>
                    计入报班学时
                    <span style={{ color: tokens.inkSoft }}>
                      （按本课时长扣减所选成员的学时）
                    </span>
                  </span>
                }
              />
            </div>
            {effectiveCountHours && accounts.length === 0 && (
              <HintBox tone="error" className="full" sx={{ mt: 0 }}>
                {familyId ? '本家庭还没有学时账户，请先到「学时账户」页添加。' : '请先选择家庭。'}
              </HintBox>
            )}
          </>
        )}
        <HintBox className="full" sx={{ mt: 0 }}>
          {showLesson
            ? '填写场地名称后，保存时会同时写入一条场地记录并自动关联到本堂课；留空则只保存课程。'
            : '这类记录只写入场地记录，不会出现在课程手记中。'}
        </HintBox>
      </div>

      <div className="form-section">
        <span>本次场地</span>
      </div>

      <ToggleButtonGroup
        exclusive
        value={type}
        aria-label="场地分类"
        onChange={(_, v: string | null) => v && chooseType(v)}
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '8px',
          border: 0,
          borderRadius: 0,
          backgroundColor: 'transparent',
          overflow: 'visible',
          '& .MuiToggleButtonGroup-grouped': {
            border: `1px solid ${tokens.line}`,
            borderRadius: '2px',
            margin: 0,
            padding: '10px 6px',
            display: 'flex',
            flexDirection: 'column',
            gap: '3px',
            fontSize: '11.5px',
            lineHeight: 1.4,
          },
        }}
      >
        {COURT_TYPES.map((t) => (
          <ToggleButton key={t.id} value={t.id}>
            <span style={{ fontSize: 17, lineHeight: 1 }}>{t.icon}</span>
            {t.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <div className="form-grid" style={{ marginTop: 14 }}>
        <SelectInput
          label="场地材质"
          name="surface"
          value={surface}
          onChange={setSurface}
          options={SURFACES}
        />
        <TextInput
          label="场地费用（元）"
          name="cost"
          value={cost}
          onChange={setCost}
          type="number"
          min={0}
          step="0.01"
        />
        <Autocomplete<{ id: string; label: string; username: string }, false, false, true>
          freeSolo
          options={partnerOptions}
          inputValue={partners}
          onInputChange={(_, v, reason) => {
            setPartners(v)
            if (reason === 'input' || reason === 'clear') {
              setSelectedPartnerId(reason === 'clear' ? '' : resolvePartnerByText(v))
            }
          }}
          onChange={(_, v, reason) => {
            if (reason === 'selectOption' && v && typeof v !== 'string') {
              setPartners(v.label)
              setSelectedPartnerId(v.id)
            } else if (v === null || reason === 'clear') {
              setPartners('')
              setSelectedPartnerId('')
            } else if (typeof v === 'string') {
              setPartners(v)
              setSelectedPartnerId(resolvePartnerByText(v))
            }
          }}
          getOptionLabel={(o) => (typeof o === 'string' ? o : o.label)}
          isOptionEqualToValue={(o, v) => typeof v !== 'string' && o.id === v.id}
          renderInput={(params) => (
            <TextField
              {...params}
              fullWidth
              label="同行 / 约球对象"
              name="partners"
              placeholder="下拉选家人或直接输入"
            />
          )}
          renderOption={(props, o) => {
            const { key, ...rest } = props
            return (
              <li key={key} {...rest}>
                <span>{o.label}</span>
                {o.username !== o.label && <span className="combo-date">@{o.username}</span>}
              </li>
            )
          }}
          noOptionsText="没有同家庭成员，可直接输入"
        />
        <HintBox className="full" sx={{ mt: 0 }}>
          {existingBooking?.syncedFrom
            ? '这条场地由家人共享同步，编辑只影响你自己的记录。'
            : '可下拉选择同家庭成员，也可直接输入其他同行人；选择家人时会自动把本场场地同步到他的记录中。'}
        </HintBox>
        <HintBox className="full" sx={{ mt: 0 }}>
          本场 {fmtHours(num(duration) / 60)} 小时；场地费用留空视为免费场。填写起止时间会自动计算时长，也可以直接输入分钟数。
        </HintBox>
        {!showLesson && (
          <TextArea
            label="备注"
            name="courtNotes"
            value={courtNotes}
            onChange={setCourtNotes}
            placeholder="场地状况、预约渠道、今天练了什么…"
          />
        )}
      </div>

      {showLesson && (
        <>
          <div className="form-section">
            <span>本次练习的技术大类与掌握度</span>
            <Button
              startIcon={<Icon name="plus" />}
              variant="outlined"
              size="small"
              type="button"
              onClick={() =>
                setRows((p) => [...p, { skillId: skills[0]?.id ?? '', level: 2, note: '' }])
              }
            >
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

          <HintBox>
            掌握度：初识 → 分解 → 连贯 → 对抗 → 实战。同一个大类可在不同课程里反复打分，进度取历史最高。
          </HintBox>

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
            <HintBox tone="error">
              还没有技术大类可打分，请先到「动作进度」页添加一个大类。
            </HintBox>
          )}
        </>
      )}
    </Modal>
  )
}
