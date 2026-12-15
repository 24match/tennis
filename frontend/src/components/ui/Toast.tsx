import { useRef } from 'react'
import { Alert, Snackbar } from '@mui/material'
import { useAppStore, type ToastState } from '../../store/useAppStore'
import { ToastTransition } from '../../theme/transitions'

/**
 * 全局提示条：MUI Snackbar + Alert。
 * - 底部居中滑入，2.8 秒后自动收起，也可点右侧 × 立即关闭
 * - 失败类提示用 error 语义（暗红底），其余用深绿底金边
 * - 退出动画期间保留最后一条文案，避免收起时内容闪空
 */
export function Toast() {
  const toast = useAppStore((s) => s.toast)
  const dismissToast = useAppStore((s) => s.dismissToast)

  const lastRef = useRef<ToastState | null>(null)
  if (toast) lastRef.current = toast
  const current = toast ?? lastRef.current

  const handleClose = (_event?: unknown, reason?: string) => {
    // 点击空白处不收起，避免误触把刚出现的提示关掉
    if (reason === 'clickaway') return
    dismissToast()
  }

  return (
    <Snackbar
      key={current?.key ?? 0}
      open={!!toast}
      autoHideDuration={2800}
      onClose={handleClose}
      slots={{ transition: ToastTransition }}
      slotProps={{ transition: { timeout: { enter: 240, exit: 180 } } }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert
        severity={current?.severity === 'error' ? 'error' : 'success'}
        variant="filled"
        onClose={dismissToast}
        sx={{ minWidth: 220, maxWidth: 'calc(100vw - 32px)' }}
      >
        {current?.msg}
      </Alert>
    </Snackbar>
  )
}
