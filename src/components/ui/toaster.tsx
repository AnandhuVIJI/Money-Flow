import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useFinanceStore } from '@/store/useFinanceStore'

export function Toaster() {
  const toasts = useFinanceStore((s) => s.toasts)
  const dismissToast = useFinanceStore((s) => s.dismissToast)

  if (toasts.length === 0) return null

  return (
    <div className="fixed right-4 bottom-20 z-50 flex w-full max-w-sm flex-col gap-2 sm:bottom-5">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {t.variant === 'success' && (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          )}
          {t.variant === 'error' && (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          )}
          {t.variant === 'info' && (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#142C42] dark:text-sky-400" />
          )}
          <div className="flex-1 text-xs">
            <p className="font-semibold text-slate-900 dark:text-slate-100">{t.title}</p>
            {t.description && (
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">{t.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}
