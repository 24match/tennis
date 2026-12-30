import { Icon } from './ui/Icon'
import { useState } from 'react'
import { Button } from '@mui/material'
import { useAppStore } from '../store/useAppStore'

/** 数据库未连接时的横幅提示 */
export function ConnBanner() {
  const online = useAppStore((s) => s.online)
  const lastError = useAppStore((s) => s.lastError)
  const testConnection = useAppStore((s) => s.testConnection)
  const refresh = useAppStore((s) => s.refresh)
  const [retrying, setRetrying] = useState(false)

  if (online) return null

  const retry = async () => {
    if (retrying) return
    setRetrying(true)
    try {
      await testConnection(true)
      await refresh(true)
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div className="conn-banner" role={lastError ? 'alert' : 'status'} aria-live="polite">
      {lastError ? <Icon name="wifi-off" /> : <span className="conn-dot" aria-hidden="true" />}
      <span>
        {lastError ? '暂时无法连接，请稍后重试。' : '正在连接…'}
      </span>
      <Button startIcon={<Icon name="refresh-cw" />} variant="outlined" size="small" onClick={retry} loading={retrying} disabled={retrying}>
        重新连接
      </Button>
    </div>
  )
}
