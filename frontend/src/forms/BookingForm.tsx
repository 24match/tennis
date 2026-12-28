import { useMemo, useRef, useState } from 'react'
import {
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
} from '@mui/material'
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded'
import { Modal } from '../components/ui/Modal'
import { SubmitButton } from '../components/ui/SubmitButton'
import { SelectInput, TextArea, TextInput } from '../components/ui/fields'
import { BOOKING_STATUS, COURT_TYPES, SURFACES } from '../constants'
import { useAppStore } from '../store/useAppStore'
import { tokens } from '../theme/tokens'
import type { Booking } from '../types'
import { fmtDate, fmtHours, num, splitSlot, todayStr } from '../utils/format'

/** 最近使用过的场地，用于输入框的下拉提示 */
function useRecentVenues() {
  const bookings = useAppStore((s) => s.data.bookings)
  return useMemo(() => {
    const seen = new Set<string>()
    const out: Array<{ name: string; date: string }> = []
    ;[...bookings]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .forEach((b) => {
        const n = (b.name || '').trim()
        if (n && !seen.has(n)) {
          seen.add(n)
          out.push({ name: n, date: b.date })
        }
      })
    return out
  }, [bookings])
}

export function BookingForm({ id }: { id?: string }) {
  const bookings = useAppStore((s) => s.data.bookings)
  const closeModal = useAppStore((s) => s.closeModal)
  const saveBooking = useAppStore((s) => s.saveBooking)
  const showToast = useAppStore((s) => s.showToast)

  const existing = id ? bookings.find((x) => x.id === id) : undefined
  const venues = useRecentVenues()

  const [date, setDate] = useState(existing?.date ?? todayStr())
  const [name, setName] = useState(existing?.name ?? '')
  const [type, setType] = useState(existing?.type ?? 'outdoor')
  const [surface, setSurface] = useState(existing?.surface ?? '硬地')
  const [status, setStatus] = useState(existing?.status ?? 'done')
  const [city, setCity] = useState(existing?.city ?? '')
  const [address, setAddress] = useState(existing?.address ?? '')
  const [mapUrl, setMapUrl] = useState(existing?.mapUrl ?? '')
  const [duration, setDuration] = useState(String(existing?.duration ?? 60))
  const [free, setFree] = useState(existing?.cost === 0)
  const [cost, setCost] = useState(String(existing?.cost || ''))
  const [partners, setPartners] = useState(existing?.partners ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')

  const [slotStart, setSlotStart] = useState(() => splitSlot(existing?.timeSlot)[0])
  const [slotEnd, setSlotEnd] = useState(() => splitSlot(existing?.timeSlot)[1])

  const [comboOpen, setComboOpen] = useState(false)
  // Menu 需要锚定元素：挂在场地名称输入框（TextField 的根节点）上
  const nameFieldRef = useRef<HTMLDivElement>(null)

  const onSubmit = async () => {
    if (!name.trim()) {
      showToast('请填写场地名称', 'info')
      return
    }
    const rec: Booking = {
      id: existing?.id ?? '',
      date,
      name: name.trim(),
      type: type || 'other',
      surface,
      city: city.trim(),
      address: address.trim(),
      mapUrl: mapUrl.trim(),
      timeSlot:
        slotStart && slotEnd ? `${slotStart}-${slotEnd}` : slotStart || slotEnd || '',
      duration: num(duration),
      cost: free ? 0 : num(cost),
      status: status || 'done',
      partners: partners.trim(),
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    }
    await saveBooking(rec, id)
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

  return (
    <Modal
      title={existing ? '编辑场地记录' : '记一次打球'}
      eyebrow={existing ? 'EDIT COURT LOG' : 'NEW COURT LOG'}
      onClose={closeModal}
      onSubmit={onSubmit}
      footer={
        <>
          <Button variant="outlined" type="button" onClick={closeModal}>
            取消
          </Button>
          <SubmitButton>
            {existing ? '保存修改' : '保存场地记录'}
          </SubmitButton>
        </>
      }
    >
      <div className="form-grid">
        <TextInput label="打球日期" name="date" value={date} onChange={setDate} type="date" required />

        <TextField
          ref={nameFieldRef}
          label="场地名称"
          name="name"
          value={name}
          placeholder="如：体育中心 3 号场"
          required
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
                    <ExpandMoreRoundedIcon fontSize="small" />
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
                onClick={() => {
                  setName(v.name)
                  setComboOpen(false)
                }}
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
      </div>

      <div className="form-section">
        <span>场地分类</span>
      </div>

      <ToggleButtonGroup
        exclusive
        value={type}
        aria-label="场地分类"
        onChange={(_, v: string | null) => v && setType(v)}
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '8px',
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
        <SelectInput
          label="状态"
          name="status"
          value={status}
          onChange={setStatus}
          options={BOOKING_STATUS.map((s) => ({ v: s.id, t: s.label }))}
        />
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
          min={status === 'done' ? 1 : 0}
          required
        />
        <div className="court-fee">
          <TextField
            label="场地费用（元）"
            name="cost"
            value={free ? '0' : cost}
            onChange={(e) => setCost(e.target.value)}
            type="number"
            disabled={free}
            required={!free}
            slotProps={{ htmlInput: { min: 0, step: '0.01' } }}
          />
          <FormControlLabel
            control={<Checkbox checked={free} onChange={(e) => setFree(e.target.checked)} />}
            label="免费场"
          />
        </div>
        <TextInput
          label="同行 / 约球对象"
          name="partners"
          value={partners}
          onChange={setPartners}
          placeholder="选填"
        />
        <p className="hint full" style={{ margin: 0 }}>
          本场 {fmtHours(num(duration) / 60)} 小时。填写起止时间可自动计算时长，也可以直接输入分钟数。
        </p>
        <TextInput
          label="城市 / 区域"
          name="city"
          value={city}
          onChange={setCity}
          placeholder="如：珠海 · 香洲"
        />
        <TextInput
          label="详细地址"
          name="address"
          value={address}
          onChange={setAddress}
          placeholder="街道、门牌、场馆楼层"
        />
        <TextInput
          label="球场定位链接"
          name="mapUrl"
          value={mapUrl}
          onChange={setMapUrl}
          full
          placeholder="粘贴地图分享链接，例如 https://…"
        />
        <p className="hint" style={{ gridColumn: '1/-1', margin: 0 }}>
          定位链接可粘贴你在地图 App 里复制的分享地址，列表里点「打开定位 ↗」即可跳转。
        </p>

        <TextArea
          label="备注"
          name="notes"
          value={notes}
          onChange={setNotes}
          placeholder="灯光、风向、场地状况、预约渠道…"
        />
      </div>
    </Modal>
  )
}
