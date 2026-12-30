import { useState } from 'react'
import { CourtCrest } from './ui/CourtCrest'
import { Icon, type IconName } from './ui/Icon'
import { Button, Drawer, IconButton, ListItemButton, MenuItem, Select, Tab, Tabs, Tooltip, useMediaQuery } from '@mui/material'
import { Tag } from './ui/Tag'
import { VIEW_META, type ViewKey } from '../constants'
import { useAppStore } from '../store/useAppStore'

const TABS: Array<{ key: ViewKey; icon: IconName; label: string; superOnly?: boolean }> = [
  { key: 'overview', icon: 'grid', label: '总览' },
  { key: 'lessons', icon: 'book-open', label: '课程手记' },
  { key: 'skills', icon: 'target', label: '动作进度' },
  { key: 'courts', icon: 'map-pin', label: '场地记录' },
  { key: 'rackets', icon: 'shopping-bag', label: '装备花费' },
  { key: 'hours', icon: 'clock', label: '学时账户' },
  { key: 'data', icon: 'database', label: '数据与连接', superOnly: true },
]

type Navigation = { view: ViewKey; onChange: (v: ViewKey) => void }

function MobileNav({ view, onChange, tabs, scope, account }: Navigation & {
  tabs: typeof TABS
  scope: string
  account: (close: () => void) => React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <nav className="nav">
      <div className="wrap mobile-bar">
        <Button
          startIcon={<Icon name="menu" size={21} />}
          aria-label="打开导航菜单"
          aria-expanded={open}
          aria-controls={open ? 'mobile-navigation' : undefined}
          onClick={() => setOpen(true)}
        >
          {tabs.find((t) => t.key === view)?.label}
        </Button>
        {scope && <span><Icon name="users" size={15} />{scope}</span>}
      </div>
      <Drawer
        anchor="left"
        open={open}
        onClose={close}
        slotProps={{ paper: { id: 'mobile-navigation', className: 'mobile-drawer', 'aria-label': '导航菜单' } }}
      >
        <div className="drawer-heading">
          <CourtCrest />
          网球课记
          <IconButton aria-label="关闭导航菜单" onClick={close} color="inherit">
            <Icon name="x" size={21} />
          </IconButton>
        </div>
        <nav aria-label="页面切换" className="drawer-links">
          {tabs.map((t) => (
            <ListItemButton
              key={t.key}
              selected={view === t.key}
              aria-current={view === t.key ? 'page' : undefined}
              onClick={() => {
                close()
                onChange(t.key)
              }}
            >
              <Icon name={t.icon} size={19} />
              {t.label}
              {view === t.key && <Icon name="check" size={17} />}
            </ListItemButton>
          ))}
        </nav>
        {account(close)}
      </Drawer>
    </nav>
  )
}

export function Nav({ view, onChange }: Navigation) {
  const me = useAppStore((s) => s.data.me)
  const families = useAppStore((s) => s.data.families)
  const familyView = useAppStore((s) => s.familyView)
  const switchFamily = useAppStore((s) => s.switchFamily)
  const doLogout = useAppStore((s) => s.doLogout)
  const openModal = useAppStore((s) => s.openModal)

  const isSuper = me?.role === 'super'
  const roleText = isSuper ? '超级管理员' : '家庭成员'
  const visibleTabs = TABS.filter((t) => !t.superOnly || isSuper)

  const mobile = useMediaQuery('(max-width:820px)')
  const account = (close?: () => void) => (
    <div className="nav-user">
      {me && isSuper && (
        <Select
          size="small"
          displayEmpty
          startAdornment={<Icon name="users" />}
          value={familyView}
          onChange={(e) => switchFamily(e.target.value)}
          inputProps={{ 'aria-label': '选择家庭' }}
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
            <Icon name="user" size={15} />
            <b>{me.displayName || me.username}</b>
            <Tag tone={isSuper ? 'purple' : 'neutral'}>{roleText}</Tag>
            {!isSuper && <span className="user-family">{me.familyName || ''}</span>}
          </span>
        </Tooltip>
      )}

      {me && !isSuper && (
        <Button startIcon={<Icon name="key" />} variant="text" size="small" onClick={() => {
          close?.()
          openModal({ kind: 'password' })
        }}>
          改密码
        </Button>
      )}

      {me && (
        <Button startIcon={<Icon name="log-out" />} variant="text" size="small" onClick={() => {
          close?.()
          doLogout()
        }}>
          退出
        </Button>
      )}
    </div>
  )

  if (mobile) {
    const scope = isSuper
      ? families.find((f) => f.id === familyView)?.name || '全部家庭'
      : me?.familyName || me?.displayName || me?.username || ''
    return <MobileNav view={view} onChange={onChange} tabs={visibleTabs} scope={scope} account={account} />
  }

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
            <Tab key={t.key} value={t.key} icon={<Icon name={t.icon} size={17} />} iconPosition="start" label={t.label} title={VIEW_META[t.key].desc} />
          ))}
        </Tabs>

        {account()}
      </div>
    </nav>
  )
}
