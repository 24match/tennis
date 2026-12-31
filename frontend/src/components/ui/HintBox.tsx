import { Alert, Box } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import type { ReactNode } from 'react'
import { tokens } from '../../theme/tokens'

/** 普通说明随表单排版，只有错误才显示警示框。 */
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
  if (tone === 'info') {
    return (
      <Box role="note" className={className}
        sx={{ mt: 1, fontSize: '12px', lineHeight: 1.65, color: tokens.inkSoft, ...sx }}>
        {children}
      </Box>
    )
  }
  return (
    <Alert
      severity="error"
      variant="outlined"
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
        boxShadow: 'none',
        backgroundColor: tokens.redSoft,
        border: '1px solid rgba(156,68,56,.35)',
        borderLeft: `3px solid ${tokens.red}`,
        color: tokens.red,
        '& .MuiAlert-icon': {
          p: 0,
          mr: '8px',
          fontSize: '15px',
          lineHeight: 1.6,
          color: tokens.red,
        },
        '& .MuiAlert-message': { p: 0, flex: 1 },
        ...sx,
      }}
    >
      {children}
    </Alert>
  )
}
