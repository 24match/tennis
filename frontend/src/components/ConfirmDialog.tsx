import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded'
import { DialogTransition } from '../theme/transitions'
import { useConfirmStore } from '../store/useConfirmStore'
import { tokens } from '../theme/tokens'

/** 全局确认弹窗宿主：挂在 App 根部，渲染 useConfirmStore 发起的确认请求。 */
export function ConfirmDialog() {
  const open = useConfirmStore((s) => s.open)
  const title = useConfirmStore((s) => s.title)
  const message = useConfirmStore((s) => s.message)
  const confirmText = useConfirmStore((s) => s.confirmText)
  const destructive = useConfirmStore((s) => s.destructive)
  const settle = useConfirmStore((s) => s.settle)

  return (
    <Dialog
      open={open}
      onClose={() => settle(false)}
      maxWidth="xs"
      fullWidth
      slots={{ transition: DialogTransition }}
      slotProps={{ transition: { timeout: { enter: 220, exit: 160 } } }}
      aria-labelledby="confirm-title"
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }} id="confirm-title">
        <WarningAmberRoundedIcon
          fontSize="small"
          sx={{ color: destructive ? tokens.red : tokens.gold }}
        />
        <span style={{ fontSize: 15 }}>{title}</span>
      </DialogTitle>
      <DialogContent sx={{ fontSize: 13, lineHeight: 1.75, color: tokens.inkSoft }}>
        {message}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={() => settle(false)} autoFocus>
          取消
        </Button>
        <Button
          variant="contained"
          color={destructive ? 'error' : 'primary'}
          onClick={() => settle(true)}
        >
          {confirmText}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
