import { useState, type FormEvent } from 'react'
import { Alert, Button, CircularProgress, Link, TextField } from '@mui/material'
import { useAppStore } from '../store/useAppStore'
import { AdminLogin } from '../admin/AdminLogin'
import { CourtCrest } from './ui/CourtCrest'

/**
 * 登录 / 初始化界面。
 * 首次使用（后端还没有超级管理员）时自动切到「创建超级管理员」模式。
 * 超级管理员走独立入口（AdminLogin），家庭用户保持这套界面。
 */
/**
 * 登录 / 初始化界面的分流入口。
 * 首次使用（后端还没有超级管理员）时自动切到「创建超级管理员」模式。
 * 超级管理员走独立入口（AdminLogin），家庭用户保持这套界面。
 */
export function AuthScreen() {
  const authView = useAppStore((s) => s.authView)
  if (authView === 'admin') return <AdminLogin />
  return <UserAuthScreen />
}

function UserAuthScreen() {
  const authMode = useAppStore((s) => s.authMode)
  const initializing = useAppStore((s) => s.initializing)
  const submitting = useAppStore((s) => s.submitting)
  const submitAuth = useAppStore((s) => s.submitAuth)
  const setAuthView = useAppStore((s) => s.setAuthView)

  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  if (initializing) {
    return (
      <div className="auth-screen" role="status" aria-live="polite">
        <div className="auth-card auth-loading">
          <div className="auth-crest">
            <CourtCrest />
          </div>
          <CircularProgress size={22} thickness={3} aria-label="正在加载" />
          <p>正在读取登录状态…</p>
        </div>
      </div>
    )
  }

  if (authMode === null) return null

  const isSetup = authMode === 'setup'

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await submitAuth({ username, password, displayName })
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败')
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-crest">
          <CourtCrest />
        </div>
        <p className="eyebrow">THE GRASS COURT NOTEBOOK</p>
        <h2>{isSetup ? '创建超级管理员' : '登录'}</h2>
        <p className="auth-desc">
          {isSetup
            ? '超级管理员是平台账号，不属于任何家庭，可以查看所有家庭的数据。'
            : '记录属于你自己，也属于你的家庭。'}
        </p>

        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <TextField
            label="用户名"
            name="username"
            required
            autoComplete="username"
            placeholder="字母或数字"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
          />

          {isSetup && (
            <TextField
              label="显示名称"
              name="displayName"
              placeholder="如：沛毅"
              autoComplete="nickname"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          )}

          <TextField
            label="密码"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="至少 6 位"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error && (
            <Alert severity="error" variant="filled" sx={{ py: 0.25, fontSize: '12px' }}>
              {error}
            </Alert>
          )}

          <Button
            variant="contained"
            fullWidth
            type="submit"
            loading={submitting}
            sx={{ mt: 1, py: '10px' }}
          >
            {isSetup ? '创建并进入' : '登录'}
          </Button>
        </form>

        <p className="auth-hint">
          {isSetup
            ? '建好后可在「数据与连接」里新建家庭、添加家庭成员。'
            : '忘记密码请联系超级管理员重置。'}
        </p>

        {!isSetup && (
          <Link
            component="button"
            type="button"
            underline="hover"
            variant="body2"
            color="text.secondary"
            onClick={() => setAuthView('admin')}
            sx={{ display: 'block', mx: 'auto', fontSize: '12px' }}
          >
            超级管理员登录
          </Link>
        )}
      </div>
    </div>
  )
}
