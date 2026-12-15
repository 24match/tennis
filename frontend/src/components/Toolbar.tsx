import type { ReactNode } from 'react'
import { InputAdornment, TextField } from '@mui/material'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'

/** 工具条：左侧筛选/搜索，右侧计数 */
export function Toolbar({ children, count }: { children?: ReactNode; count?: string }) {
  return (
    <div className="toolbar">
      {children}
      {count != null && <span className="toolbar-count">{count}</span>}
    </div>
  )
}

/** 搜索框：MUI TextField + 前置放大镜图标 */
export function SearchInput({
  value,
  onChange,
  placeholder,
  id,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  id: string
}) {
  return (
    <TextField
      id={id}
      type="search"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoComplete="off"
      sx={{ maxWidth: 340, flex: '1 1 220px' }}
      slotProps={{
        htmlInput: { 'aria-label': placeholder },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchRoundedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
            </InputAdornment>
          ),
        },
      }}
    />
  )
}
