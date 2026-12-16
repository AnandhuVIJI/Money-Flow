import { CheckCircle2, Download, PlusSquare, Share, Smartphone } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives'
import { usePwaStatus } from '@/lib/pwa'

export function InstallGuideContent({
  onInstalled,
}: {
  onInstalled?: () => void
}) {
  const { isStandalone, isIOS, canNativeInstall, promptNativeInstall } = usePwaStatus()

  if (isStandalone) {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-4 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16A34A]" />
        <div>
          <p className="font-bold">MoneyFlow is running as an installed app</p>
          <p className="mt-0.5 opacity-85">
            Offline shell caching and standalone full-screen mode are active.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4 text-xs">
      {canNativeInstall && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#142C42] p-4 text-white">
          <div>
            <p className="font-bold">Install MoneyFlow App</p>
            <p className="mt-0.5 text-[11px] text-slate-300">
              Add MoneyFlow directly to your device home screen for instant launch.
            </p>
          </div>
          <Button
            variant="accent"
            size="sm"
            onClick={async () => {
              const accepted = await promptNativeInstall()
              if (accepted && onInstalled) onInstalled()
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Install
          </Button>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[#142C42] dark:text-emerald-400" />
            <p className="font-bold text-slate-900 dark:text-white">
              Install on iPhone (iOS Safari)
            </p>
          </div>
          {isIOS && <Badge variant="success">iPhone Detected</Badge>}
        </div>

        <ol className="mt-3 space-y-2.5 text-slate-600 dark:text-slate-300">
          <li className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#142C42] text-[10px] font-bold text-white dark:bg-emerald-600">
              1
            </span>
            <span>
              Open MoneyFlow in <strong>Safari</strong> on your iPhone (over HTTPS or your deployed
              URL).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#142C42] text-[10px] font-bold text-white dark:bg-emerald-600">
              2
            </span>
            <span className="flex flex-wrap items-center gap-1">
              Tap the <Share className="inline h-3.5 w-3.5 text-sky-600" /> <strong>Share</strong>{' '}
              button in Safari&apos;s bottom toolbar.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#142C42] text-[10px] font-bold text-white dark:bg-emerald-600">
              3
            </span>
            <span className="flex flex-wrap items-center gap-1">
              Scroll down and tap <PlusSquare className="inline h-3.5 w-3.5 text-emerald-600" />{' '}
              <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
            </span>
          </li>
        </ol>
      </div>
    </div>
  )
}

export function InstallAppModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Install MoneyFlow on Your Phone"
      subtitle="Progressive Web App (PWA) · Offline shell & Home Screen ready"
    >
      <InstallGuideContent onInstalled={onClose} />
    </Dialog>
  )
}

export function InstallAppCard() {
  const { isStandalone } = usePwaStatus()
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-[#142C42] dark:text-emerald-400" />
          <CardTitle>Install MoneyFlow App (iPhone & Mobile PWA)</CardTitle>
        </div>
        <Badge variant={isStandalone ? 'success' : 'navy'}>
          {isStandalone ? 'Installed (Standalone)' : 'PWA Ready'}
        </Badge>
      </CardHeader>
      <CardContent>
        <InstallGuideContent />
      </CardContent>
    </Card>
  )
}
