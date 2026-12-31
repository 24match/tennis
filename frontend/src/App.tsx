import { useEffect, useRef } from 'react'
import { AuthScreen } from './components/AuthScreen'
import AdminDashboard from './admin/dashboard/Dashboard'
import { ConfirmDialog } from './components/ConfirmDialog'
import { ConnBanner } from './components/ConnBanner'
import { Footer } from './components/Footer'
import { Hero } from './components/Hero'
import { ModalHost } from './components/ModalHost'
import { Nav } from './components/Nav'
import { Toast } from './components/ui/Toast'
import { useHashRoute } from './hooks/useHashRoute'
import { useAppStore } from './store/useAppStore'
import type { ModalKind } from './types'
import { CourtsView } from './views/CourtsView'
import { DataView } from './views/DataView'
import { HoursView } from './views/HoursView'
import { LessonsView } from './views/LessonsView'
import { OverviewView } from './views/OverviewView'
import { RacketsView } from './views/RacketsView'
import { SkillsView } from './views/SkillsView'

/** 支持 ?open=lesson|booking|skill|racket 深链直接打开对应表单 */
const OPEN_PARAM_KINDS: Record<string, ModalKind> = {
  lesson: 'lesson',
  booking: 'booking',
  skill: 'skill',
  racket: 'racket',
}

export default function App() {
  const init = useAppStore((s) => s.init)
  const me = useAppStore((s) => s.data.me)
  const adminMode = useAppStore((s) => s.adminMode)
  const openModal = useAppStore((s) => s.openModal)
  const testConnection = useAppStore((s) => s.testConnection)

  const [view, navigate] = useHashRoute()

  const bootedRef = useRef(false)
  const deepLinkRef = useRef(false)

  // 启动：拉取会话状态并初始化数据
  useEffect(() => {
    if (bootedRef.current) return
    bootedRef.current = true
    init()
  }, [init])

  // 深链：登录后按 ?open=xxx 打开对应表单
  useEffect(() => {
    if (!me || deepLinkRef.current) return
    deepLinkRef.current = true
    const param = new URLSearchParams(window.location.search).get('open')
    const kind = param ? OPEN_PARAM_KINDS[param] : undefined
    if (kind) openModal({ kind })
  }, [me, openModal])

  // 「数据与连接」是超管专属，普通成员即便手动改 hash 也不会进入
  useEffect(() => {
    if (!me) return
    if (me.role !== 'super' && view === 'data') navigate('overview')
  }, [me, view, navigate])

  // 进入「数据与连接」时刷新一次连接状态
  useEffect(() => {
    if (view === 'data' && me?.role === 'super') testConnection(true)
  }, [view, me, testConnection])

  // 超管登录后默认进入管理控制台；「记分界面」按钮可切回经典视图浏览家庭数据
  const adminConsole = me?.role === 'super' && adminMode

  return (
    <>
      {!adminConsole && <div className="grain" aria-hidden="true" />}

      <AuthScreen />

      {adminConsole ? (
        <AdminDashboard />
      ) : (
        <>
          <Hero />

          <Nav view={view} onChange={navigate} />

          <div className="wrap main-wrap">
            <ConnBanner />

            {/* key 随页签变化触发一次淡入上移，切页不再「硬切」 */}
            <main key={view} className="view-enter">
              {view === 'overview' && <OverviewView />}
              {view === 'lessons' && <LessonsView />}
              {view === 'skills' && <SkillsView />}
              {view === 'courts' && <CourtsView />}
              {view === 'rackets' && <RacketsView />}
              {view === 'hours' && <HoursView />}
              {view === 'data' && me?.role === 'super' && <DataView />}
            </main>
          </div>

          <Footer />
        </>
      )}

      <ModalHost />
      <ConfirmDialog />
      <Toast />
    </>
  )
}
