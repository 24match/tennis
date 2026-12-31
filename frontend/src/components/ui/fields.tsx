import { MenuItem, TextField } from '@mui/material'

/* ============================================================
   表单控件：MUI TextField / Select 封装。
   对外 props 与迁移前保持一致，9 个业务表单无需改动调用方式；
   标签浮动、必填星号、错误态、焦点环都由 MUI 与主题统一负责。
   ============================================================ */

interface TextInputProps {
  label: string
  name: string
  value: string | number
  onChange: (value: string) => void
  type?: 'text' | 'date' | 'time' | 'number' | 'password' | 'search'
  placeholder?: string
  helperText?: string
  required?: boolean
  /** 跨满整行（配合 .form-grid 的两列网格） */
  full?: boolean
  step?: string
  min?: number
  list?: string
  autoComplete?: string
}

export function TextInput({
  label,
  name,
  value,
  onChange,
  type = 'text',
  placeholder,
  helperText,
  required,
  full,
  step,
  min,
  list,
  autoComplete,
}: TextInputProps) {
  return (
    <TextField
      className={full ? 'full' : undefined}
      label={label}
      name={name}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      type={type}
      placeholder={placeholder}
      helperText={helperText}
      required={required}
      autoComplete={autoComplete}
      slotProps={{ htmlInput: { step, min, list } }}
    />
  )
}

export interface SelectOption {
  v: string | number
  t: string
}

interface SelectInputProps {
  label: string
  name: string
  value: string | number
  onChange: (value: string) => void
  options: Array<SelectOption | string>
  full?: boolean
  required?: boolean
}

export function SelectInput({ label, name, value, onChange, options, full, required }: SelectInputProps) {
  return (
    <TextField
      select
      className={full ? 'full' : undefined}
      label={label}
      name={name}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      // displayEmpty 会让空值也渲染首项文字（如「不关联场地」）；
      // 此时必须强制 label 浮到边框上，否则两者叠在同一行。
      slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
    >
      {options.map((o, i) => {
        const v = typeof o === 'string' ? o : o.v
        const t = typeof o === 'string' ? o : o.t
        return (
          <MenuItem key={`${String(v)}-${i}`} value={v}>
            {t}
          </MenuItem>
        )
      })}
    </TextField>
  )
}

interface TextAreaProps {
  label: string
  name: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  full?: boolean
}

export function TextArea({ label, name, value, onChange, placeholder, full = true }: TextAreaProps) {
  return (
    <TextField
      className={full ? 'full' : undefined}
      label={label}
      name={name}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      multiline
      minRows={3}
    />
  )
}

/** 隐藏字段：用于把固定值一起提交 */
export function HiddenInput({ name, value }: { name: string; value: string | number }) {
  return <input type="hidden" name={name} value={value} />
}
