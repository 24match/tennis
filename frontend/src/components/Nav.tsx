import { Button, MenuItem, Select, Tab, Tabs, Tooltip } from '@mui/material'
import { Tag } from './ui/Tag'
import { VIEW_META, type ViewKey } from '../constants'
import { useAppStore } from '../store/useAppStore'

const TABS: Array<{ key: ViewKey; label: string; superOnly?: boolean }> = [
  { key: 'overview', label: '总览' },
  { key: 'lessons', label: '课程手记' },
  { key: 'skills', label: '动作进度' },
  { key: 'courts', label: '订场记录' },
  { key: 'rackets', label: '球拍与花费' },
  { key: 'hours', label: '学时账户' },
  { key: 'data', label: '数据与连接', superOnly: true },
]

/** 顶部导航：MUI Tabs 页签 + 家庭切换 + 用户信息 */
export function Nav({ view, onChange }: { view: ViewKey; onChange: (v: ViewKey) => void }) {
  const me = useAppStore((s) => s.data.me)
  const families = useAppStore((s) => s.data.families)
  const familyView = useAppStore((s) => s.familyView)
  const switchFamily = useAppStore((s) => s.switchFamily)
  const doLogout = useAppStore((s) => s.doLogout)
  const openModal = useAppStore((s) => s.openModal)

  const isSuper = me?.role === 'super'
  const roleText = isSuper ? '超级管理员' : '家庭成员'
  const visibleTabs = TABS.filter((t) => !t.superOnly || isSuper)

  return (
    <nav className="nav">
      <div className="wrap nav-inner">
        <Tabs
          value={view}
          onChange={(_, v: ViewKey) => onChange(v)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="页面切换"
          sx={{ flex: 1, minWidth: 0 }}
        >
          {visibleTabs.map((t) => (
            <Tab key={t.key} value={t.key} label={t.label} title={VIEW_META[t.key].desc} />
          ))}
        </Tabs>

        <div className="nav-user">
          {me && isSuper && (
            <Select
              size="small"
              displayEmpty
              value={familyView}
              onChange={(e) => switchFamily(e.target.value)}
              aria-label="选择家庭"
              sx={{
                minWidth: 132,
                '& .MuiSelect-select': { py: '5px', fontSize: '12px' },
              }}
            >
              <MenuItem value="">全部家庭</MenuItem>
              {families.map((f) => (
                <MenuItem key={f.id} value={f.id}>
                  {f.name}
                  {f.members ? `（${f.members}人）` : ''}
                </MenuItem>
              ))}
            </Select>
          )}

          {me && (
            <Tooltip title={me.username} arrow placement="bottom">
              <span className="user-chip">
                <b>{me.displayName || me.username}</b>
                <Tag tone={isSuper ? 'purple' : 'neutral'}>{roleText}</Tag>
                {!isSuper && <span className="user-family">{me.familyName || ''}</span>}
              </span>
            </Tooltip>
          )}

          {me && !isSuper && (
            <Button variant="text" size="small" onClick={() => openModal({ kind: 'password' })}>
              改密码
            </Button>
          )}

          {me && (
            <Button variant="text" size="small" onClick={() => doLogout()}>
              退出
            </Button>
          )}
        </div>
      </div>
    </nav>
  )
}
