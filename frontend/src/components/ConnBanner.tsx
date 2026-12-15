import { useAppStore } from '../store/useAppStore'
import { Button } from '@mui/material'

/** 数据库未连接时的横幅提示 */
export function ConnBanner() {
  const online = useAppStore((s) => s.online)
  const lastError = useAppStore((s) => s.lastError)
  const testConnection = useAppStore((s) => s.testConnection)
  const refresh = useAppStore((s) => s.refresh)

  if (online) return null

  const retry = async () => {
    await testConnection(true)
    await refresh(true)
  }

  return (
    <div className="conn-banner">
      <span className="conn-dot" aria-hidden="true" />
      <span>
        {lastError
          ? `连接数据库失败：${lastError}。请在项目目录执行 go run . 启动后端。`
          : '正在连接数据库…'}
      </span>
      <Button variant="outlined" size="small" onClick={retry}>
        重新连接
      </Button>
    </div>
  )
}
