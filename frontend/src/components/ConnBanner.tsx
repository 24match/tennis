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
      <span className="conn-dot" aria-hidden="true" />
      <span>
        {lastError
          ? `连接数据库失败：${lastError}。请在项目目录执行 go run . 启动后端。`
          : '正在连接数据库…'}
      </span>
      <Button variant="outlined" size="small" onClick={retry} loading={retrying} disabled={retrying}>
        重新连接
      </Button>
    </div>
  )
}
