import type { AppData, Dashboard, User, Booking, CoachHour, Lesson } from '../types'

/**
 * 极薄的 API 客户端。
 * - 统一超时（12s）、统一错误信息、统一 401 处理。
 * - 登录态走 cookie，所以必须带 credentials: 'include'。
 */

// 页面由 Go 服务同源提供时走相对路径；本地以 vite dev server 打开时同样走 /api，
// 由 vite 代理到本机 8080。数据库连接串只在后端 .env 中配置，页面不保存任何设置。
const API_BASE = '/api'

const TIMEOUT_MS = 12000

/** 会话失效时的回调，由 store 注册，避免 client ↔ store 循环依赖 */
type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(fn: UnauthorizedHandler | null): void {
  onUnauthorized = fn
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

interface FetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
}

export async function apiFetch<T = unknown>(path: string, opts?: FetchOptions): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(API_BASE + path, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(opts?.headers || {}) },
      credentials: 'include',
      signal: ctrl.signal,
      cache: 'no-store',
      body: opts?.body === undefined ? undefined : JSON.stringify(opts.body),
    })

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>

    if (res.status === 401 && !path.startsWith('/auth/')) {
      onUnauthorized?.()
      throw new ApiError('登录已失效，请重新登录', 401)
    }
    if (!res.ok) {
      const msg = (data.error as string) || `HTTP ${res.status}`
      throw new ApiError(msg, res.status)
    }
    return data as T
  } catch (err) {
    if (err instanceof ApiError) throw err
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('请求超时，请稍后重试')
    }
    throw new ApiError(err instanceof Error ? err.message : '网络异常')
  } finally {
    clearTimeout(timer)
  }
}

/* ---------------- 资源接口 ---------------- */

export const health = () => apiFetch<{ database?: string; app_version?: string; counts?: Record<string, number> }>('/health')
export const authStatus = () => apiFetch<{ needSetup: boolean; authed: boolean; me: unknown }>('/auth/status')

export const login = (payload: { username: string; password: string }) =>
  apiFetch('/auth/login', { method: 'POST', body: payload })

export const setup = (payload: { username: string; password: string; displayName: string }) =>
  apiFetch('/auth/setup', { method: 'POST', body: payload })

export const logout = () => apiFetch('/auth/logout', { method: 'POST' })

export const changePassword = (payload: { oldPassword: string; newPassword: string }) =>
  apiFetch('/auth/password', { method: 'POST', body: payload })

export const fetchDashboard = (today: string, family: string) =>
  apiFetch<{ me: User; metrics: Dashboard }>(`/pages/dashboard?${new URLSearchParams({ today, family })}`)

export const checkSessionDate = (params: Record<string, string>) =>
  apiFetch<{ exists: boolean }>(`/pages/same-day?${new URLSearchParams(params)}`)

export const fetchState = (family?: string) =>
  apiFetch<Partial<AppData>>(`/state${family ? `?family=${encodeURIComponent(family)}` : ''}`)

const familyQuery = (family?: string) => family ? `?family=${encodeURIComponent(family)}` : ''

export const replaceState = (payload: unknown, family?: string) =>
  apiFetch('/state' + familyQuery(family), { method: 'PUT', body: payload })

export const writeRecord = (resource: string, rec: unknown, id?: string, family?: string) =>
  apiFetch((id ? `/${resource}/${encodeURIComponent(id)}` : `/${resource}`) + familyQuery(family), {
    method: id ? 'PUT' : 'POST',
    body: rec,
  })

export const deleteRecord = (resource: string, id: string) =>
  apiFetch(`/${resource}/${encodeURIComponent(id)}`, { method: 'DELETE' })

export const deleteFamily = (id: string) =>
  apiFetch(`/families?id=${encodeURIComponent(id)}`, { method: 'DELETE' })

export const createFamily = (name: string) =>
  apiFetch('/families', { method: 'POST', body: { name } })

export const createUser = (payload: {
  familyId: string
  username: string
  displayName: string
  password: string
}) => apiFetch('/users', { method: 'POST', body: payload })

export const fetchUsers = (familyId: string) =>
  apiFetch<Array<{ id: string; username: string; displayName: string; role: string }>>(
    `/users?familyId=${encodeURIComponent(familyId)}`,
  )

/** 超级管理员重置指定用户密码（后端统一重置为 123456） */
export const resetUserPassword = (userId: string) =>
  apiFetch<{ ok: boolean; username: string; password: string }>('/users/reset-password', {
    method: 'POST',
    body: { userId },
  })

export interface FamilyUser {
  id: string
  username: string
  displayName: string
  role: string
  familyId: string
  familyName: string
}

/** 当前家庭的用户列表（普通成员也可读取，供同行下拉选择） */
export const fetchFamilyUsers = (family?: string) =>
  apiFetch<FamilyUser[]>('/family-users' + familyQuery(family))

export const saveHours = (payload: Omit<CoachHour, 'createdAt'>, family?: string) => apiFetch('/hours' + familyQuery(family), { method: 'POST', body: payload })

/** 合并录入：同一事务写入场地记录与课程记录（自主练习只传 booking） */
export const saveSession = (
  payload: { booking?: Booking | null; lesson?: Lesson | null; deleteLessonId?: string; partnerUserId?: string },
  family?: string,
) => apiFetch<{ ok: boolean; bookingId?: string; lessonId?: string }>(
  '/sessions' + familyQuery(family),
  { method: 'POST', body: payload },
)

export const deleteHours = (id: string) =>
  apiFetch(`/hours?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
