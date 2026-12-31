import { useState, type FormEvent } from 'react'
import { Alert, Box, Button, CircularProgress, Link, Paper, TextField, Typography } from '@mui/material'
import SportsTennisRoundedIcon from '@mui/icons-material/SportsTennisRounded'
import { useAppStore } from '../store/useAppStore'
import AppTheme from './shared-theme/AppTheme'

/**
 * 超级管理员专属登录页（与 MUI Dashboard 模板同一套主题）。
 * 与家庭用户的 AuthScreen 完全分开；后端还没有超管时自动进入「创建超级管理员」。
 */
export function AdminLogin() {
  return (
    <AppTheme>
      <AdminLoginForm />
    </AppTheme>
  )
}

function AdminLoginForm() {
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
      <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'background.default' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }} role="status" aria-live="polite">
          <CircularProgress size={28} thickness={3.6} aria-label="正在加载" />
          <Typography variant="body2" color="text.secondary">正在读取登录状态…</Typography>
        </Box>
      </Box>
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
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'background.default', p: 2 }}>
      <Paper elevation={0} sx={{ width: '100%', maxWidth: 420, p: 5, border: 1, borderColor: 'divider', borderRadius: 4, boxShadow: '0 10px 40px rgb(28 33 48 / 6%)' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3 }}>
          <Box
            aria-hidden="true"
            sx={{
              width: 44, height: 44, borderRadius: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: (t) => `linear-gradient(135deg, ${t.palette.primary.main}, ${t.palette.primary.dark})`,
              color: 'primary.contrastText', flexShrink: 0,
            }}
          >
            <SportsTennisRoundedIcon fontSize="small" />
          </Box>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>网球课记 · 管理控制台</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: '.08em' }}>SUPER ADMIN</Typography>
          </Box>
        </Box>

        <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>
          {isSetup ? '创建超级管理员' : '管理员登录'}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          {isSetup
            ? '超级管理员是平台账号，不属于任何家庭，可以查看所有家庭的数据。'
            : '仅限超级管理员使用，家庭用户请从应用首页登录。'}
        </Typography>

        <form onSubmit={onSubmit} noValidate>
          <TextField
            label="用户名"
            name="username"
            required
            fullWidth
            autoComplete="username"
            placeholder="字母或数字"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
            sx={{ mb: 2 }}
          />

          {isSetup && (
            <TextField
              label="显示名称"
              name="displayName"
              fullWidth
              placeholder="如：沛毅"
              autoComplete="nickname"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              sx={{ mb: 2 }}
            />
          )}

          <TextField
            label="密码"
            name="password"
            type="password"
            required
            fullWidth
            autoComplete={isSetup ? 'new-password' : 'current-password'}
            placeholder="至少 6 位"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error && (
            <Alert severity="error" variant="filled" sx={{ mt: 2, py: 0.25, fontSize: '13px' }}>
              {error}
            </Alert>
          )}

          <Button type="submit" fullWidth size="large" variant="contained" loading={submitting} sx={{ mt: 3, py: 1.2 }}>
            {isSetup ? '创建并进入控制台' : '登录控制台'}
          </Button>
        </form>

        <Typography variant="body2" color="text.secondary" sx={{ mt: 3, textAlign: 'center' }}>
          {isSetup
            ? '建好后即可在控制台里新建家庭、添加家庭成员。'
            : '忘记密码请联系其他超级管理员重置。'}
        </Typography>

        <Box sx={{ mt: 1.5, textAlign: 'center' }}>
          <Link
            component="button"
            type="button"
            underline="hover"
            variant="body2"
            color="text.secondary"
            onClick={() => setAuthView('user')}
          >
            返回家庭用户登录
          </Link>
        </Box>
      </Paper>
    </Box>
  )
}
