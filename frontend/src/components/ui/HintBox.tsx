import { Alert } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import type { ReactNode } from 'react'
import { tokens } from '../../theme/tokens'

/**
 * 表单内的填写说明 / 提示框。
 * 用 MUI Alert 框起来，配色沿用「温网草地 + 复古俱乐部」的令牌：
 * 浅米底 + 细边框 + 左侧金色强调条，错误提示切换为红色。
 */
export function HintBox({
  children,
  tone = 'info',
  className = '',
  sx,
}: {
  children: ReactNode
  tone?: 'info' | 'error'
  className?: string
  sx?: SxProps<Theme>
}) {
  const isError = tone === 'error'
  return (
    <Alert
      severity={isError ? 'error' : 'info'}
      variant="outlined"
      role="note"
      className={`hint-box ${className}`.trim()}
      sx={{
        mt: 1,
        mb: 0,
        py: '7px',
        px: '11px',
        borderRadius: '2px',
        fontSize: '11.5px',
        lineHeight: 1.7,
        alignItems: 'flex-start',
        backgroundColor: isError ? tokens.redSoft : 'rgba(177,139,63,.06)',
        border: `1px solid ${isError ? 'rgba(156,68,56,.35)' : tokens.line}`,
        borderLeft: `3px solid ${isError ? tokens.red : tokens.gold}`,
        color: isError ? tokens.red : tokens.inkSoft,
        '& .MuiAlert-icon': {
          p: 0,
          mr: '8px',
          fontSize: '15px',
          lineHeight: 1.6,
          color: isError ? tokens.red : tokens.gold,
        },
        '& .MuiAlert-message': { p: 0, flex: 1 },
        ...sx,
      }}
    >
      {children}
    </Alert>
  )
}
