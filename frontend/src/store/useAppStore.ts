import { askConfirm } from './useConfirmStore'
import { create } from 'zustand'
import * as api from '../api/client'
import { setUnauthorizedHandler } from '../api/client'
import type {
  AppData,
  CoachHour,
  Filters,
  ModalState,
  Racket,
  SessionPayload,
  Skill,
  User,
} from '../types'
import { todayStr, uid } from '../utils/format'
import { buildDemo } from '../utils/demo'

const emptyData = (): AppData => ({
  version: 1,
  demo: false,
  me: null,
  families: [],
  summary: null,
  hours: null,
  skills: [],
  lessons: [],
  bookings: [],
  rackets: [],
  coachHours: [],
})

/** 后端返回的整包数据做一次规整，缺字段补默认值 */
function normalize(d: Partial<AppData> | null | undefined): AppData {
  const s: AppData = {
    version: 1,
    demo: false,
    me: (d?.me as User | null) ?? null,
    families: Array.isArray(d?.families) ? d.families : [],
    summary: d?.summary ?? null,
    hours: d?.hours ?? null,
    skills: Array.isArray(d?.skills) ? d.skills : [],
    lessons: Array.isArray(d?.lessons) ? d.lessons : [],
    bookings: Array.isArray(d?.bookings) ? d.bookings : [],
    rackets: Array.isArray(d?.rackets) ? d.rackets : [],
    coachHours: Array.isArray(d?.coachHours) ? d.coachHours : [],
  }
  s.lessons.forEach((l) => {
    if (!Array.isArray(l.skills)) l.skills = []
    if (l.countHours === undefined) l.countHours = true // 老备份默认计入学时
  })
  return s
}

export type AuthMode = 'login' | 'setup' | null

/** 登录入口：user = 家庭用户界面；admin = 超级管理员控制台 */
export type AuthView = 'user' | 'admin'

/** 提示条语义：成功/普通提示用深绿，失败用暗红（由 MUI Alert 的 severity 决定） */
export type ToastSeverity = 'success' | 'info' | 'error'

export interface ToastState {
  msg: string
  severity: ToastSeverity
  /** 每次弹出递增，用于重置自动关闭计时 */
  key: number
}

interface AppState {
  /* 数据 */
  data: AppData
  /* 连接状态 */
  online: boolean
  lastError: string
  dbInfo: string
  countsText: string
  appVersion: string
  /* 会话 */
  authMode: AuthMode
  /** 登录入口：决定展示家庭用户界面还是超管控制台登录页 */
  authView: AuthView
  /** 超管登录后 true 显示管理控制台；false 时切回经典记分界面浏览家庭数据 */
  adminMode: boolean
  /** 首次读取会话状态时保持遮罩，避免空数据页闪现 */
  initializing: boolean
  familyView: string
  /* 过滤条件 */
  filters: Filters
  /* UI */
  modal: ModalState | null
  toast: ToastState | null
  submitting: boolean
  /* 写操作进行中（供提交按钮显示 loading，并防止重复提交） */
  saving: boolean

  /* ---------- 生命周期 ---------- */
  init: () => Promise<void>
  refresh: (quiet?: boolean, family?: string) => Promise<boolean>
  testConnection: (quiet?: boolean) => Promise<boolean>

  /* ---------- 会话 ---------- */
  submitAuth: (payload: {
    username: string
    password: string
    displayName: string
  }) => Promise<boolean>
  doLogout: () => Promise<void>
  switchFamily: (v: string) => Promise<void>
  setAuthView: (v: AuthView) => void
  setAdminMode: (v: boolean) => void

  /* ---------- UI ---------- */
  setFilter: <K extends keyof Filters>(key: K, value: Filters[K]) => void
  openModal: (modal: ModalState) => void
  closeModal: () => void
  showToast: (msg: string, severity?: ToastSeverity) => void
  dismissToast: () => void

  /* ---------- 业务写入 ---------- */
  commit: (task: () => Promise<unknown>, okMsg?: string) => Promise<boolean>
  /** 合并录入课程 / 场地：一次提交写入两张表（自主练习只写场地） */
  saveSession: (payload: SessionPayload) => Promise<boolean>
  saveRacket: (rec: Racket, id?: string) => Promise<boolean>
  saveSkill: (rec: Skill, id?: string) => Promise<boolean>
  removeRecord: (resource: string, id: string, okMsg?: string) => Promise<boolean>
  saveHoursAccount: (payload: Omit<CoachHour, 'createdAt'>) => Promise<boolean>
  removeHoursAccount: (id: string) => Promise<boolean>
  createFamily: (name: string) => Promise<boolean>
  createMember: (payload: {
    familyId: string
    username: string
    displayName: string
    password: string
  }) => Promise<boolean>
  removeFamily: (id: string) => Promise<boolean>
  updatePassword: (oldPassword: string, newPassword: string) => Promise<boolean>
  resetMemberPassword: (userId: string) => Promise<boolean>

  /* ---------- 备份 ---------- */
  exportJSON: () => void
  importJSON: (file: File) => Promise<void>
  loadDemo: () => Promise<boolean>
  clearAll: () => Promise<boolean>
}

let toastKey = 0

let refreshSequence = 0

export function familyScope(state: AppState) {
  if (!state.familyView) return '全部家庭'
  const family = state.data.families.find(f => f.id === state.familyView)
  return '家庭「' + (family?.name ?? state.familyView) + '」'
}

const records = '课程、场地、装备和教练学时账户'

export const useAppStore = create<AppState>((set, get) => ({
  data: emptyData(),
  online: false,
  lastError: '',
  dbInfo: '',
  countsText: '',
  appVersion: '',
  authMode: null,
  authView: 'user',
  adminMode: true,
  initializing: true,
  familyView: '',
  filters: { lesson: '', skill: '', court: '', courtType: 'all', courtLesson: 'all', racket: '' },
  modal: null,
  toast: null,
  submitting: false,
  saving: false,

  /* ---------------- 生命周期 ---------------- */

  init: async () => {
    try {
      const status = await api.authStatus()
      if (status.needSetup) {
        set({ authMode: 'setup' })
        return
      }
      if (!status.authed) {
        set({ authMode: 'login' })
        return
      }
      set({ authMode: null })
      await get().testConnection(true)
      await get().refresh(true)
    } catch (err) {
      const message = err instanceof Error ? err.message : '无法连接后端'
      set({ lastError: message, online: false, authMode: 'login' })
      get().showToast('暂时无法连接，请稍后重试。', 'error')
    } finally {
      set({ initializing: false })
    }
  },

  refresh: async (quiet = false, family = get().familyView) => {
    const seq = ++refreshSequence
    try {
      const { me, metrics } = await api.fetchDashboard(todayStr(), family)
      if (seq !== refreshSequence || get().authMode) return false
      const { summary, families } = metrics
      set({ familyView: family, data: { ...emptyData(), me, metrics, summary, families }, online: true, lastError: '' })
      return true
    } catch (err) {
      if (seq !== refreshSequence) return false
      const message = err instanceof Error ? err.message : '读取失败'
      set({ online: false, lastError: message })
      if (!quiet) get().showToast('加载记录失败，请稍后重试。', 'error')
      return false
    }
  },

  testConnection: async (quiet = false) => {
    try {
      const h = await api.health()
      const counts = h.counts
      set({
        online: true,
        lastError: '',
        dbInfo: h.database || 'PostgreSQL',
        appVersion: h.app_version || '',
        countsText: counts
          ? `课程 ${counts.lessons} · 场地 ${counts.bookings} · 动作 ${counts.skills}`
          : '',
      })
      if (!quiet) get().showToast('已连上 PostgreSQL')
      return true
    } catch (err) {
      const message = err instanceof Error ? err.message : '连接失败'
      set({ online: false, lastError: message })
      if (!quiet) get().showToast('连接失败：' + message, 'error')
      return false
    }
  },

  /* ---------------- 会话 ---------------- */

  submitAuth: async ({ username, password, displayName }) => {
    const mode = get().authMode
    set({ submitting: true })
    try {
      const payload = { username: username.trim(), password, displayName: displayName.trim() }
      if (mode === 'setup') await api.setup(payload)
      else await api.login({ username: payload.username, password })

      set({ authMode: null, familyView: '' })
      await get().refresh(true)

      // 从超管入口登录的家庭账号不算数：立即登出并提示走正确的入口
      if (get().authView === 'admin' && get().data.me?.role !== 'super') {
        try {
          await api.logout()
        } catch {
          /* 登出失败也照常回退界面 */
        }
        set({ data: emptyData(), authMode: 'login' })
        throw new Error('该账号不是超级管理员，请从「家庭用户登录」进入')
      }

      await get().testConnection(true)
      get().showToast(mode === 'setup' ? '初始化完成，开始记录吧' : '欢迎回来')
      return true
    } catch (err) {
      throw err
    } finally {
      set({ submitting: false })
    }
  },

  doLogout: async () => {
    try {
      await api.logout()
    } catch {
      /* 即使后端登出失败，本地也要清空 */
    }
    set({
      data: emptyData(),
      authMode: 'login',
      authView: 'user',
      adminMode: true,
      familyView: '',
      modal: null,
    })
  },

  switchFamily: async (v) => {
    if (!(await get().refresh(false, v))) return
    const f = get().data.families.find((x) => x.id === v)
    get().showToast(v ? `已切换到 ${f?.name || '所选家庭'}` : '显示全部家庭')
  },

  setAuthView: (v) => set({ authView: v }),

  setAdminMode: (v) => set({ adminMode: v }),

  /* ---------------- UI ---------------- */

  setFilter: (key, value) =>
    set((s) => ({ filters: { ...s.filters, [key]: value } })),

  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null }),

  showToast: (msg, severity = 'success') =>
    set({ toast: { msg, severity, key: ++toastKey } }),
  dismissToast: () => set({ toast: null }),

  /* ---------------- 业务写入 ---------------- */

  commit: async (task, okMsg) => {
    if (get().saving) return false
    set({ saving: true })
    try {
      await task()
      await get().refresh(true)
      if (okMsg) get().showToast(okMsg)
      return true
    } catch (err) {
      const message = err instanceof Error ? err.message : '操作失败'
      set({ lastError: message, online: false })
      get().showToast('操作失败：' + message, 'error')
      return false
    } finally {
      set({ saving: false })
    }
  },

  saveSession: async (payload) => {
    const msg = payload.lesson
      ? (payload.lesson.id ? '记录已更新' : '这堂课已保存')
      : (payload.deleteLessonId ? '已转为场地记录' : '场地记录已保存')
    const ok = await get().commit(() => api.saveSession(payload, get().familyView), msg)
    if (ok) get().closeModal()
    return ok
  },

  saveRacket: async (rec, id) => {
    const ok = await get().commit(
      () => api.writeRecord('rackets', { ...rec, id: id || rec.id || uid() }, id),
      id ? '装备记录已更新' : '装备花费已记录',
    )
    if (ok) get().closeModal()
    return ok
  },

  saveSkill: async (rec, id) => {
    const ok = await get().commit(
      () => api.writeRecord('skills', { ...rec, id: id || rec.id || uid() }, id),
      id ? '动作已更新' : '动作已添加',
    )
    if (ok) get().closeModal()
    return ok
  },

  removeRecord: async (resource, id, okMsg = '记录已删除') =>
    get().commit(() => api.deleteRecord(resource, id), okMsg),

  saveHoursAccount: async (payload) => {
    const ok = await get().commit(() => api.saveHours(payload, get().familyView), '教练学时已保存')
    if (ok) get().closeModal()
    return ok
  },

  removeHoursAccount: async (id) =>
    get().commit(() => api.deleteHours(id), '学时账户已删除'),

  createFamily: async (name) => {
    const ok = await get().commit(() => api.createFamily(name), '家庭已创建')
    if (ok) get().closeModal()
    return ok
  },

  createMember: async (payload) => {
    const ok = await get().commit(() => api.createUser(payload), '成员账号已创建')
    if (ok) get().closeModal()
    return ok
  },

  removeFamily: async (id) =>
    get().commit(async () => {
      await api.deleteFamily(id)
      if (get().familyView === id) set({ familyView: '' })
    }, '家庭已删除'),

  updatePassword: async (oldPassword, newPassword) => {
    const ok = await get().commit(
      () => api.changePassword({ oldPassword, newPassword }),
      '密码已更新',
    )
    if (ok) get().closeModal()
    return ok
  },

  resetMemberPassword: async (userId) => {
    let newPassword = ''
    const ok = await get().commit(async () => {
      const res = await api.resetUserPassword(userId)
      newPassword = res.password
    })
    if (ok) get().showToast(`密码已重置为 ${newPassword}`)
    return ok
  },

  /* ---------------- 备份（只落文件，不写浏览器存储） ---------------- */

  exportJSON: async () => {
    let backup
    try {
      backup = await api.fetchState(get().familyView)
    } catch {
      get().showToast('读取完整备份失败，请重试', 'error')
      return
    }
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = '网球课记-备份-' + todayStr() + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    get().showToast('已导出数据库内容')
  },

  importJSON: async (file) => {
    const family = get().familyView
    if (!family) {
      get().showToast('请先选择一个家庭，再导入数据', 'error')
      return
    }
    try {
      const text = await file.text()
      const d = JSON.parse(text)
      if (!d || !Array.isArray(d.lessons) || !Array.isArray(d.bookings) || !Array.isArray(d.skills)) {
        throw new Error('文件格式不正确')
      }
      if (get().familyView !== family) return
      if (!(await askConfirm(`导入将覆盖${familyScope(get())}的${records}。请先导出备份。`, {
        title: '确认导入', confirmText: '覆盖并导入', destructive: true,
      })) || get().familyView !== family) return
      await get().commit(() => api.replaceState(normalize(d), family), '导入成功，已写入数据库')
    } catch (err) {
      const message = err instanceof Error ? err.message : '导入失败'
      get().showToast('导入失败：' + message, 'error')
    }
  },

  loadDemo: async () => {
    const family = get().familyView
    if (!family) {
      get().showToast('请先选择一个家庭，再写入演示数据', 'error')
      return false
    }
    if (!(await askConfirm(`演示数据将覆盖${familyScope(get())}的${records}。请先导出备份。`, {
      title: '写入演示数据', confirmText: '确认覆盖', destructive: true,
    })) || family !== get().familyView) return false
    const demo = buildDemo((get().data.metrics?.skills || []).map((s) => ({ ...s, note: '' })))
    demo.skills = [] // 动作库为共享字典，保留数据库中的备注
    return get().commit(() => api.replaceState(demo, family), '演示数据已写入数据库')
  },

  clearAll: async () => {
    const family = get().familyView
    const scope = familyScope(get())
    if (!(await askConfirm(`将删除${scope}的${records}，保留动作库。此操作不可恢复，请先导出备份。`, {
      title: '清空业务数据', confirmText: '继续', destructive: true,
    }))) return false
    if (!(await askConfirm(`确认永久删除${scope}的${records}？`, {
      title: '最后确认', confirmText: '永久删除', destructive: true,
    })) || family !== get().familyView) return false
    return get().commit(
      () =>
        api.replaceState({
          version: 1,
          demo: false,
          skills: [],
          lessons: [],
          bookings: [],
          rackets: [],
        }, family),
      '业务数据已清空',
    )
  },
}))

/* 401 时把界面切回登录态 */
setUnauthorizedHandler(() => {
  useAppStore.setState({ authMode: 'login' })
})
