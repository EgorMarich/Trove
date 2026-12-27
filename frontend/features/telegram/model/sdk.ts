export type Insets = Partial<Record<'top' | 'bottom' | 'left' | 'right', number>>
export type TelegramWebApp = {
  initData: string
  ready?: () => void
  expand?: () => void
  openLink?: (url: string) => void
  BackButton?: { show: () => void; hide: () => void; onClick: (handler: () => void) => void; offClick: (handler: () => void) => void }
  HapticFeedback?: { selectionChanged: () => void; impactOccurred: (style: 'light') => void }
  safeAreaInset?: Insets
  contentSafeAreaInset?: Insets
  onEvent?: (event: string, handler: () => void) => void
  offEvent?: (event: string, handler: () => void) => void
}

export function webApp(): TelegramWebApp | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as Window & { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp
}

let pending: Promise<TelegramWebApp | undefined> | undefined
export function loadTelegramSdk() {
  if (webApp()) return Promise.resolve(webApp())
  if (pending) return pending
  if (typeof document === 'undefined') return Promise.resolve(undefined)
  pending = new Promise<TelegramWebApp | undefined>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-web-app.js'
    const fail = () => {
      clearTimeout(timeout)
      script.remove()
      reject(new Error('TELEGRAM_SDK_UNAVAILABLE'))
    }
    const timeout = window.setTimeout(fail, 8000)
    script.onload = () => { clearTimeout(timeout); resolve(webApp()) }
    script.onerror = fail
    document.head.appendChild(script)
  }).finally(() => { pending = undefined })
  return pending
}

export function safeInset(...values: (number | undefined)[]) {
  // Treat missing/invalid SDK fields as zero. Bound values defensively.
  return Math.max(0, ...values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 200))
}

export function selectionFeedback() {
  try { webApp()?.HapticFeedback?.selectionChanged() } catch { /* older WebViews */ }
}
