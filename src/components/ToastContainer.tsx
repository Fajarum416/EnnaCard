import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useToast, type ToastType } from '../store/useToast'

const TYPE_STYLES: Record<
  ToastType,
  { border: string; iconBg: string; iconColor: string; defaultTitle: string; icon: ReactNode }
> = {
  info: {
    border: 'border-accent/40',
    iconBg: 'bg-accent/15',
    iconColor: 'text-accent',
    defaultTitle: 'Pengingat Belajar',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
      </svg>
    ),
  },
  success: {
    border: 'border-success/40',
    iconBg: 'bg-success/15',
    iconColor: 'text-success',
    defaultTitle: 'Berhasil',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
      </svg>
    ),
  },
  warning: {
    border: 'border-warning/40',
    iconBg: 'bg-warning/15',
    iconColor: 'text-warning',
    defaultTitle: 'Perhatian',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
      </svg>
    ),
  },
  error: {
    border: 'border-error/40',
    iconBg: 'bg-error/15',
    iconColor: 'text-error',
    defaultTitle: 'Terjadi Kesalahan',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
      </svg>
    ),
  },
}

export function ToastContainer() {
  const navigate = useNavigate()
  const toasts = useToast((s) => s.toasts)
  const dismiss = useToast((s) => s.dismiss)

  return (
    <div className="fixed top-2.5 sm:top-4 left-1/2 -translate-x-1/2 w-max max-w-[calc(100vw-1rem)] sm:max-w-[calc(100vw-2rem)] z-[200] flex flex-col items-center gap-1.5 sm:gap-2 pointer-events-none">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const style = TYPE_STYLES[t.type]
          const actions = t.actions?.length ? t.actions : t.action ? [t.action] : []
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              role="alert"
              className={`pointer-events-auto bg-panel border sm:border-2 ${style.border} rounded-xl sm:rounded-2xl px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-lg sm:shadow-xl flex flex-col gap-2`}
            >
              <div className="flex items-start gap-2 sm:gap-3">
                <div className={`w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl ${style.iconBg} ${style.iconColor} flex items-center justify-center shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5 sm:[&>svg]:w-5 sm:[&>svg]:h-5`}>
                  {style.icon}
                </div>

                <div className="flex-1 min-w-0 text-[11px] sm:text-sm leading-tight sm:leading-snug pt-0.5">
                  <span className="font-bold text-ink">{t.title ?? style.defaultTitle}</span>
                  <span className="text-muted"> — {t.message}</span>
                </div>

                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Tutup notifikasi"
                  title="Tutup notifikasi"
                  className="text-muted hover:text-ink p-1 rounded-md cursor-pointer bg-transparent border-0 shrink-0 transition-colors"
                >
                  <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {actions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pl-8 sm:pl-11">
                  {actions.map((act) => (
                    <button
                      key={act.to}
                      type="button"
                      onClick={() => {
                        dismiss(t.id)
                        navigate(act.to)
                      }}
                      className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-accent hover:bg-accent/90 text-white font-semibold text-[11px] sm:text-xs whitespace-nowrap shrink-0 cursor-pointer border-0 transition-colors shadow-xs"
                    >
                      <span>{act.label}</span>
                      <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
                      </svg>
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
