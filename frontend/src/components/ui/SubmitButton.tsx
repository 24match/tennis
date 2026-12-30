import { Icon } from './Icon'
import { Button } from '@mui/material'
import type { ReactNode } from 'react'
import { useAppStore } from '../../store/useAppStore'

/**
 * 表单提交按钮：读取全局 saving 状态。
 * - 写操作进行中显示 loading 并禁用，防止重复提交
 * - 文案在 loading 时自动替换为“保存中…”，无需各表单关心
 */
export function SubmitButton({ children }: { children: ReactNode }) {
  const saving = useAppStore((s) => s.saving)
  return (
    <Button
      variant="contained"
      startIcon={<Icon name="check" size={17} />}
      type="submit"
      loading={saving}
      loadingIndicator="保存中…"
      disabled={saving}
    >
      {children}
    </Button>
  )
}
