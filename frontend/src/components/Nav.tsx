import { useRef, useState } from 'react'
import { CourtCrest } from './ui/CourtCrest'
import { Icon, type IconName } from './ui/Icon'
import { Button, ButtonBase, ClickAwayListener, Drawer, IconButton, ListItemButton, MenuItem, Select, Tab, Tabs, useMediaQuery } from '@mui/material'
import type { User } from '../types'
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

function AccountMenu({ me, closeDrawer }: { me: User; closeDrawer?: () => void }) {
  const [mode, setMode] = useState<'hover' | 'click' | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const doLogout = useAppStore((s) => s.doLogout)
  const openModal = useAppStore((s) => s.openModal)
  const setAdminMode = useAppStore((s) => s.setAdminMode)

  const isSuper = me.role === 'super'
  const close = () => setMode(null)
  const choose = (action: () => void) => {
    close()
    closeDrawer?.()
    action()
  }

  return (
    <ClickAwayListener onClickAway={close}>
      <div className="account-menu"
        onPointerEnter={(e) => {
          if (!closeDrawer && e.pointerType === 'mouse' && !mode) setMode('hover')
        }}
        onPointerLeave={(e) => {
          if (mode === 'hover' && !e.currentTarget.contains(document.activeElement)) close()
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) close()
        }}
        onKeyDown={(e) => {
          if (mode && e.key === 'Escape') {
            e.stopPropagation()
            close()
            trigger.current?.focus()
          }
        }}
      >
        <ButtonBase ref={trigger} className="user-chip" aria-expanded={!!mode}
          aria-controls={mode ? 'account-actions' : undefined}
          onClick={() => setMode(mode === 'click' ? null : 'click')}>
          <span className="user-avatar"><Icon name="user" size={16} /></span>
          <b>{me.displayName || me.username}</b>
          <Icon name="chevron-down" size={14} />
        </ButtonBase>
        {mode && (
          <div id="account-actions" className="account-actions">
            <div className="account-summary">
              <b>{me.username}</b>
              {isSuper ? '超级管理员' : ['家庭成员', me.familyName].filter(Boolean).join(' · ')}
            </div>
            {!isSuper && (
              <ButtonBase onClick={() => choose(() => openModal({ kind: 'password' }))}>
                <Icon name="key" />改密码
              </ButtonBase>
            )}
            {isSuper && (
              <ButtonBase onClick={() => choose(() => setAdminMode(true))}>
                <Icon name="grid" />管理后台
              </ButtonBase>
            )}
            <ButtonBase onClick={() => choose(doLogout)}>
              <Icon name="log-out" />退出
            </ButtonBase>
          </div>
        )}
      </div>
    </ClickAwayListener>
  )
}

export function Nav({ view, onChange }: Navigation) {
  const me = useAppStore((s) => s.data.me)
  const families = useAppStore((s) => s.data.families)
  const familyView = useAppStore((s) => s.familyView)
  const switchFamily = useAppStore((s) => s.switchFamily)
  const isSuper = me?.role === 'super'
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

      {me && <AccountMenu me={me} closeDrawer={close} />}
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
