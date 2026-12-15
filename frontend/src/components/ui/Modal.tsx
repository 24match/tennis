import type { ReactNode } from 'react'
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton } from '@mui/material'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import { DialogTransition } from '../../theme/transitions'

/**
 * 弹窗外壳：基于 MUI Dialog。
 * - 过渡走自研的 DialogTransition（淡入 + 下落 + 微缩放）
 * - 焦点回收、ESC 关闭、背景滚动锁、无障碍属性都交给 MUI Dialog
 * - 传入 onSubmit 时把 Paper 直接渲染成 <form>，Enter 键即可提交
 */
export function Modal({
  title,
  eyebrow,
  onClose,
  onSubmit,
  footer,
  children,
}: {
  title: string
  eyebrow: string
  onClose: () => void
  onSubmit?: () => void
  footer?: ReactNode
  children: ReactNode
}) {
  const formSlot = onSubmit
    ? {
        component: 'form' as const,
        noValidate: false,
        onSubmit: (e: React.FormEvent<HTMLFormElement>) => {
          e.preventDefault()
          onSubmit()
        },
      }
    : {}

  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="md"
      fullWidth
      scroll="paper"
      aria-labelledby="dialog-title"
      slots={{ transition: DialogTransition }}
      slotProps={{
        transition: { timeout: { enter: 280, exit: 200 } },
        paper: formSlot as Record<string, unknown>,
      }}
    >
      <DialogTitle component="div">
        <div>
          <p className="eyebrow dark">{eyebrow}</p>
          <h3 id="dialog-title" className="dialog-title">
            {title}
          </h3>
        </div>
        <IconButton size="small" onClick={onClose} aria-label="关闭" sx={{ mt: 0.5 }}>
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent>{children}</DialogContent>

      <DialogActions>
        {footer ?? (
          <>
            <Button variant="outlined" onClick={onClose}>
              取消
            </Button>
            <Button variant="contained" type="submit">
              保存
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}
