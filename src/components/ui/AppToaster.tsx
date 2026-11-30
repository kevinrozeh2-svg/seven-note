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
      return <CheckCircle size={17} weight="fill" className="text-emerald-400" />
    case 'error':
      return <XCircle size={17} weight="fill" className="text-rose-400" />
    case 'warning':
      return <WarningCircle size={17} weight="fill" className="text-amber-400" />
    case 'loading':
      return <SpinnerGap size={16} weight="bold" className="text-[var(--app-accent)] animate-spin" />
    case 'action':
      return <ArrowRight size={15} weight="bold" className="text-[var(--app-accent)]" />
    case 'info':
    default:
      return <Info size={17} weight="fill" className="text-sky-400" />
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
      className={`pointer-events-none fixed right-3.5 z-[9999] flex flex-col gap-2 w-[332px] max-w-[calc(100vw-28px)] select-none ${
        isBottom ? 'bottom-3.5 flex-col-reverse' : 'top-3.5'
      }`}
    >
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <motion.div
            key={item.id}
            layout
            initial={{ opacity: 0, x: 32, y: isBottom ? 8 : -10, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 28, scale: 0.95 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onMouseEnter={() => pauseToastTimer(item.id)}
            onMouseLeave={() => resumeToastTimer(item.id)}
            className="sn-card pointer-events-auto group relative rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/86 backdrop-blur-2xl shadow-[0_14px_38px_-10px_rgba(0,0,0,0.48)] px-3.5 py-2.5"
          >
            {/* macOS floating hover dismiss button */}
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Cerrar aviso"
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1.5 -left-1.5 z-10 w-5 h-5 rounded-full bg-[var(--app-bg-secondary)] border border-[var(--app-border-strong)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] shadow-md flex items-center justify-center transition cursor-pointer"
            >
              <X size={10} weight="bold" />
            </button>

            <div className="flex items-start gap-2.5">
              {item.icon !== null && (
                <div className="shrink-0 mt-0.5 w-7 h-7 rounded-xl bg-black/[0.06] dark:bg-white/[0.07] border border-[var(--app-border)] flex items-center justify-center">
                  {item.icon ?? renderStateIcon(item.state)}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold text-[var(--app-text-primary)] leading-snug break-words">
                  {item.title}
                </div>
                {item.description && (
                  <div className="text-[11.5px] text-[var(--app-text-secondary)] leading-snug mt-0.5 break-words">
                    {item.description}
                  </div>
                )}

                {item.action && item.description && (
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        item.action!.onClick()
                        dismissToast(item.id)
                      }}
                      className="px-3 py-1 rounded-full text-[11px] font-medium bg-[var(--app-accent)] text-white hover:opacity-90 transition cursor-pointer"
                    >
                      {item.action.label}
                    </button>
                  </div>
                )}
              </div>

              {item.action && !item.description && (
                <button
                  type="button"
                  onClick={() => {
                    item.action!.onClick()
                    dismissToast(item.id)
                  }}
                  className="shrink-0 self-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--app-accent)] text-white hover:opacity-90 transition cursor-pointer"
                >
                  {item.action.label}
                </button>
              )}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
