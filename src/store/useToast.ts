import { create } from 'zustand'

export type ToastType = 'info' | 'success' | 'warning' | 'error'

export interface ToastAction {
  label: string
  to: string
}

export interface ToastOptions {
  title?: string
  message: string
  type?: ToastType
  action?: ToastAction
  actions?: ToastAction[]
  durationMs?: number
  persistent?: boolean
  tag?: string
}

export interface ToastItem {
  id: number
  title?: string
  message: string
  type: ToastType
  action?: ToastAction
  actions?: ToastAction[]
  persistent?: boolean
  tag?: string
}

interface ToastState {
  toasts: ToastItem[]
  show: (opts: ToastOptions) => void
  dismiss: (id: number) => void
  dismissByTag: (tag: string) => void
}

let nextId = 1

export const useToast = create<ToastState>((set) => ({
  toasts: [],
  show: ({ title, message, type = 'info', action, actions, durationMs = 4500, persistent = false, tag }) => {
    const id = nextId++
    set((s) => ({
      toasts: [
        ...(tag ? s.toasts.filter((t) => t.tag !== tag) : s.toasts),
        { id, title, message, type, action, actions, persistent, tag },
      ],
    }))
    if (!persistent && durationMs > 0) {
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
      }, durationMs)
    }
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  dismissByTag: (tag) => set((s) => ({ toasts: s.toasts.filter((t) => t.tag !== tag) })),
}))

export function showToast(messageOrOpts: string | ToastOptions, type: ToastType = 'info'): void {
  if (typeof messageOrOpts === 'string') {
    useToast.getState().show({ message: messageOrOpts, type })
  } else {
    useToast.getState().show(messageOrOpts)
  }
}
