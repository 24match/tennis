import { create } from 'zustand'

/**
 * 全局确认对话框：取代零散的 window.confirm。
 * 调用 `await askConfirm('确定删除吗？')` 得到 boolean，语义与原生 confirm 一致，
 * 但由 MUI Dialog 渲染，风格与过渡和应用的其他弹窗统一。
 */
interface ConfirmState {
  open: boolean
  message: string
  title: string
  confirmText: string
  destructive: boolean
  resolve: ((ok: boolean) => void) | null
  ask: (message: string, options?: {
    title?: string
    confirmText?: string
    destructive?: boolean
  }) => Promise<boolean>
  settle: (ok: boolean) => void
}

export const useConfirmStore = create<ConfirmState>((set, get) => ({
  open: false,
  message: '',
  title: '请确认',
  confirmText: '确定',
  destructive: false,
  resolve: null,

  ask: (message, options) =>
    new Promise<boolean>((resolve) => {
      set({
        open: true,
        message,
        title: options?.title ?? '请确认',
        confirmText: options?.confirmText ?? '确定',
        destructive: options?.destructive ?? false,
        resolve,
      })
    }),

  settle: (ok) => {
    const resolve = get().resolve
    set({ open: false, resolve: null })
    resolve?.(ok)
  },
}))

/** 与 window.confirm 同签名的便捷函数，供非 React 代码直接调用 */
export const askConfirm = (message: string, options?: {
  title?: string
  confirmText?: string
  destructive?: boolean
}): Promise<boolean> => useConfirmStore.getState().ask(message, options)
