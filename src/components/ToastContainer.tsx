import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, AlertTriangle, Bell, CheckCircle2, X } from 'lucide-react'
import { useToast, type ToastType } from '../store/useToast'

const TYPE_STYLES: Record<
  ToastType,
  { border: string; iconColor: string; defaultTitle: string; Icon: typeof Bell }
> = {
  info: {
    border: 'border-warning/45',
    iconColor: 'text-warning',
    defaultTitle: 'Pengingat Belajar',
    Icon: Bell,
  },
  success: {
    border: 'border-success/35',
    iconColor: 'text-success',
    defaultTitle: 'Berhasil',
    Icon: CheckCircle2,
  },
  warning: {
    border: 'border-warning/35',
    iconColor: 'text-warning',
    defaultTitle: 'Perhatian',
    Icon: AlertTriangle,
  },
  error: {
    border: 'border-error/35',
    iconColor: 'text-error',
    defaultTitle: 'Terjadi Kesalahan',
    Icon: AlertCircle,
  },
}

export function ToastContainer() {
  const navigate = useNavigate()
  const toasts = useToast((s) => s.toasts)
  const dismiss = useToast((s) => s.dismiss)

  return (
    <div className="toast toast-top toast-center top-14 z-[200] w-[calc(100vw-1.5rem)] max-w-sm p-2 pointer-events-none">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const { border, iconColor, defaultTitle, Icon } = TYPE_STYLES[t.type]
          const actions = t.actions?.length ? t.actions : t.action ? [t.action] : []
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              role="alert"
              className={`pointer-events-auto alert bg-base-100 border ${border} shadow-xl p-3 flex items-center gap-2.5`}
            >
              <Icon className={`w-5 h-5 shrink-0 ${iconColor}`} />

              <div className="flex-1 min-w-0 text-left space-y-2">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-base-content m-0">
                    {t.title ?? defaultTitle}
                  </p>
                  {t.message && (
                    <p className="text-[11px] text-base-content/65 mt-0.5 mb-0 leading-snug">
                      {t.message}
                    </p>
                  )}
                </div>

                {actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {actions.map((act) => (
                      <button
                        key={act.to}
                        type="button"
                        onClick={() => {
                          dismiss(t.id)
                          navigate(act.to)
                        }}
                        className="btn btn-soft btn-warning btn-xs"
                      >
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="btn btn-ghost btn-xs btn-square shrink-0 self-start"
                aria-label="Tutup notifikasi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
