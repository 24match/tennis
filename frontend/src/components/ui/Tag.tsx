import { Chip } from '@mui/material'
import type { ReactNode } from 'react'
import { tokens } from '../../theme/tokens'

/**
 * 统一的标签胶囊：基于 MUI Chip，复刻原 CSS 里 badge / type-tag / status-tag 的视觉。
 * - tone=ghost  透明底 + 金边金字（原 badge.ghost，最常用）
 * - tone=grass  浅草底 + 草绿字（原 .badge 默认）
 * - tone=purple 浅紫底 + 紫字（原 badge.api / user-role.super）
 * - tone=red    浅红底 + 红字（原 badge.err）
 * - tone=neutral 灰字灰边（原 .status-tag / .user-role）
 * - tone=outline 透明底 + 当前文字色边框（原 .type-tag，配合 sx.color）
 */
export type TagTone = 'ghost' | 'grass' | 'purple' | 'red' | 'neutral' | 'outline' | 'skill'

const toneSx: Record<TagTone, Record<string, string>> = {
  ghost: {
    color: tokens.gold,
    borderColor: tokens.goldSoft,
    backgroundColor: 'transparent',
  },
  grass: {
    color: tokens.grassDeep,
    borderColor: '#c6d8c5',
    backgroundColor: tokens.grassSoft,
  },
  purple: {
    color: tokens.purple,
    borderColor: '#dcc9dc',
    backgroundColor: tokens.purpleSoft,
  },
  red: {
    color: tokens.red,
    borderColor: '#e0bdb2',
    backgroundColor: '#f8ece8',
  },
  neutral: {
    color: tokens.inkSoft,
    borderColor: tokens.line,
    backgroundColor: '#faf7ed',
  },
  outline: {
    borderColor: 'currentColor',
    backgroundColor: 'transparent',
  },
  skill: {
    color: tokens.inkSoft,
    borderColor: tokens.lineSoft,
    backgroundColor: '#fdfbf3',
  },
}

export function Tag({
  children,
  tone = 'ghost',
  className,
  sx,
}: {
  children: ReactNode
  tone?: TagTone
  className?: string
  sx?: Record<string, unknown>
}) {
  return (
    <Chip
      label={children}
      variant="outlined"
      className={className}
      sx={{
        height: 'auto',
        fontSize: '10.5px',
        letterSpacing: '.1em',
        fontFamily: 'var(--sans)',
        '& .MuiChip-label': { px: '9px', py: '3px', lineHeight: 1.4 },
        ...toneSx[tone],
        ...sx,
      }}
    />
  )
}
