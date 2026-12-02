import React from 'react'

export type ToastState = 'success' | 'error' | 'warning' | 'info' | 'action' | 'loading'
export type ToastPosition =
  | 'top-right'
  | 'top-left'
  | 'top-center'
  | 'bottom-right'
  | 'bottom-left'
  | 'bottom-center'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastOptions {
  id?: string | number
  description?: React.ReactNode
  meta?: React.ReactNode
  duration?: number | null
  position?: ToastPosition
  icon?: React.ReactNode | null
  action?: ToastAction
  cancel?: ToastAction
  fill?: string
  roundness?: number
}

export interface ToastRecord {
  id: string
  state: ToastState
  title: React.ReactNode
  description?: React.ReactNode
  meta?: React.ReactNode
  duration: number | null
  icon?: React.ReactNode | null
  action?: ToastAction
  cancel?: ToastAction
  createdAt: number
}

type Listener = (toasts: ToastRecord[]) => void

let toastSeq = 0
let toasts: ToastRecord[] = []
const listeners = new Set<Listener>()
const timers = new Map<string, number>()

const MAX_VISIBLE_TOASTS = 5

function nextToastId(prefix: string): string {
  toastSeq += 1
  return `${prefix}-${toastSeq}-${Date.now().toString(36)}`
}

function emit(): void {
  const snapshot = [...toasts]
  listeners.forEach((fn) => fn(snapshot))
}

function clearTimer(id: string): void {
  const handle = timers.get(id)
  if (handle !== undefined) {
    window.clearTimeout(handle)
    timers.delete(id)
  }
}

export function pauseToastTimer(id: string): void {
  clearTimer(id)
}

export function resumeToastTimer(id: string, remainingMs = 2400): void {
  const item = toasts.find((t) => t.id === id)
  if (!item || item.duration === null) return
  clearTimer(id)
  const handle = window.setTimeout(() => {
    dismissToast(id)
  }, remainingMs)
  timers.set(id, handle)
}

function scheduleDismiss(id: string, duration: number | null): void {
  clearTimer(id)
  if (duration === null || !Number.isFinite(duration) || typeof window === 'undefined') return
  const handle = window.setTimeout(() => {
    dismissToast(id)
  }, duration)
  timers.set(id, handle)
}

export function dismissToast(id?: string | number): void {
  if (id === undefined) {
    for (const key of Array.from(timers.keys())) clearTimer(key)
    toasts = []
    emit()
    return
  }
  const strId = String(id)
  clearTimer(strId)
  const next = toasts.filter((t) => t.id !== strId)
  if (next.length !== toasts.length) {
    toasts = next
    emit()
  }
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener)
  listener([...toasts])
  return () => {
    listeners.delete(listener)
  }
}

function pushToast(
  state: ToastState,
  message: React.ReactNode,
  options?: ToastOptions
): string {
  const id = options?.id !== undefined ? String(options.id) : nextToastId(`sn-${state}`)
  const isPersistent =
    state === 'loading' ||
    options?.duration === Infinity ||
    options?.duration === null

  const duration = isPersistent
    ? null
    : typeof options?.duration === 'number' && options.duration > 0
      ? options.duration
      : options?.action || options?.description
        ? 5200
        : 3400

  const record: ToastRecord = {
    id,
    state,
    title: message,
    description: options?.description,
    meta: options?.meta,
    duration,
    icon: options?.icon,
    action: options?.action,
    cancel: options?.cancel,
    createdAt: Date.now()
  }

  const existingIdx = toasts.findIndex((t) => t.id === id)
  if (existingIdx >= 0) {
    toasts = toasts.map((t) => (t.id === id ? record : t))
  } else {
    toasts = [record, ...toasts].slice(0, MAX_VISIBLE_TOASTS)
  }

  scheduleDismiss(id, duration)
  emit()
  return id
}

interface ToastPromiseMessages<T> {
  loading: React.ReactNode
  success: React.ReactNode | ((data: T) => React.ReactNode)
  error: React.ReactNode | ((err: unknown) => React.ReactNode)
}

function toastPromise<T>(
  promise: Promise<T> | (() => Promise<T>),
  messages: ToastPromiseMessages<T>
): Promise<T> {
  const id = pushToast('loading', messages.loading)
  const p = typeof promise === 'function' ? promise() : promise
  p.then((data) => {
    const msg = typeof messages.success === 'function' ? messages.success(data) : messages.success
    pushToast('success', msg, { id })
  }).catch((err) => {
    const msg = typeof messages.error === 'function' ? messages.error(err) : messages.error
    pushToast('error', msg, { id })
  })
  return p
}

interface ToastFunction {
  (message: React.ReactNode, options?: ToastOptions): string
  success: (message: React.ReactNode, options?: ToastOptions) => string
  error: (message: React.ReactNode, options?: ToastOptions) => string
  warning: (message: React.ReactNode, options?: ToastOptions) => string
  info: (message: React.ReactNode, options?: ToastOptions) => string
  action: (message: React.ReactNode, options?: ToastOptions) => string
  loading: (message: React.ReactNode, options?: ToastOptions) => string
  dismiss: (id?: string | number) => void
  clear: (_position?: ToastPosition) => void
  promise: typeof toastPromise
}

const baseToast = (message: React.ReactNode, options?: ToastOptions): string =>
  pushToast(options?.action ? 'action' : 'info', message, options)

export const toast: ToastFunction = Object.assign(baseToast, {
  success: (message: React.ReactNode, options?: ToastOptions) =>
    pushToast('success', message, options),
  error: (message: React.ReactNode, options?: ToastOptions) =>
    pushToast('error', message, options),
  warning: (message: React.ReactNode, options?: ToastOptions) =>
    pushToast('warning', message, options),
  info: (message: React.ReactNode, options?: ToastOptions) =>
    pushToast('info', message, options),
  action: (message: React.ReactNode, options?: ToastOptions) =>
    pushToast('action', message, options),
  loading: (message: React.ReactNode, options?: ToastOptions) =>
    pushToast('loading', message, options),
  dismiss: (id?: string | number) => dismissToast(id),
  clear: () => dismissToast(),
  promise: toastPromise
})
