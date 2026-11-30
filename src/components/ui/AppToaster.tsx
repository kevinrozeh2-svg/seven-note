import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowRight,
  CheckCircle,
  Info,
  SpinnerGap,
  WarningCircle,
  X,
  XCircle
} from '@phosphor-icons/react'
import {
  dismissToast,
  pauseToastTimer,
  resumeToastTimer,
  subscribeToasts,
  type ToastPosition,
  type ToastRecord,
  type ToastState
} from '../../lib/toast'

interface AppToasterProps {
  theme?: 'light' | 'dark' | 'system'
  position?: ToastPosition
}

function renderStateIcon(state: ToastState) {
  switch (state) {
    case 'success':
      return <CheckCircle size={16} weight="fill" className="text-emerald-400" />
    case 'error':
      return <XCircle size={16} weight="fill" className="text-rose-400" />
    case 'warning':
      return <WarningCircle size={16} weight="fill" className="text-amber-400" />
    case 'loading':
      return <SpinnerGap size={15} weight="bold" className="text-[var(--app-accent)] animate-spin" />
    case 'action':
      return <ArrowRight size={14} weight="bold" className="text-[var(--app-accent)]" />
    case 'info':
    default:
      return <Info size={16} weight="fill" className="text-sky-400" />
  }
}

export function AppToaster({ position = 'top-right' }: AppToasterProps) {
  const [items, setItems] = useState<ToastRecord[]>([])

  useEffect(() => {
    return subscribeToasts(setItems)
  }, [])

  const isBottom = position.startsWith('bottom')

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className={`pointer-events-none fixed right-3.5 z-[9999] flex flex-col gap-2.5 w-[356px] max-w-[calc(100vw-28px)] select-none ${
        isBottom ? 'bottom-3.5 flex-col-reverse' : 'top-3.5'
      }`}
    >
      <AnimatePresence initial={false}>
        {items.map((item) => {
          const isRichCard = Boolean(item.description)

          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: isBottom ? 14 : -18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: isBottom ? 10 : -14, scale: 0.95 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onMouseEnter={() => pauseToastTimer(item.id)}
              onMouseLeave={() => resumeToastTimer(item.id)}
              style={{
                boxShadow:
                  'inset 0 1px 0 var(--prism-specular, rgba(255,255,255,0.08)), 0 18px 42px -12px rgba(0, 0, 0, 0.55)'
              }}
              className={`sn-card pointer-events-auto group relative rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/90 backdrop-blur-2xl ${
                isRichCard ? 'p-3.5' : 'px-3.5 py-2.5'
              }`}
            >
              {isRichCard ? (
                /* Rich macOS Card Layout (used for updates & detailed alerts) */
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2.5">
                    {item.icon !== null && (
                      <div className="shrink-0 w-7 h-7 rounded-xl bg-[var(--app-accent-soft)] border border-[var(--app-accent)]/25 flex items-center justify-center">
                        {item.icon ?? renderStateIcon(item.state)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 text-[13px] font-semibold tracking-tight text-[var(--app-text-primary)] leading-snug">
                      {item.title}
                    </div>

                    <button
                      type="button"
                      onClick={() => dismissToast(item.id)}
                      aria-label="Cerrar aviso"
                      className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition cursor-pointer"
                    >
                      <X size={12} weight="bold" />
                    </button>
                  </div>

                  <div className="border-t border-[var(--app-border)]/70 pt-2.5 text-[11.5px] text-[var(--app-text-secondary)] leading-relaxed break-words">
                    {item.description}
                  </div>

                  {item.action && (
                    <div className="flex items-center justify-end gap-2 pt-0.5">
                      {item.duration === null && (
                        <button
                          type="button"
                          onClick={() => dismissToast(item.id)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition cursor-pointer"
                        >
                          Más tarde
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          item.action!.onClick()
                          dismissToast(item.id)
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold bg-[var(--app-accent)] text-white hover:opacity-90 shadow-sm transition cursor-pointer"
                      >
                        <span>{item.action.label}</span>
                        <ArrowRight size={12} weight="bold" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                /* Compact macOS Pill Layout (used for quick feedback toasts) */
                <div className="flex items-center gap-2.5">
                  {item.icon !== null && (
                    <div className="shrink-0 w-7 h-7 rounded-xl bg-black/[0.06] dark:bg-white/[0.07] border border-[var(--app-border)] flex items-center justify-center">
                      {item.icon ?? renderStateIcon(item.state)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 text-[12.5px] font-medium text-[var(--app-text-primary)] leading-snug break-words">
                    {item.title}
                  </div>

                  {item.action && (
                    <button
                      type="button"
                      onClick={() => {
                        item.action!.onClick()
                        dismissToast(item.id)
                      }}
                      className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--app-accent)] text-white hover:opacity-90 transition cursor-pointer"
                    >
                      {item.action.label}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => dismissToast(item.id)}
                    aria-label="Cerrar aviso"
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition cursor-pointer"
                  >
                    <X size={11} weight="bold" />
                  </button>
                </div>
              )}
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
