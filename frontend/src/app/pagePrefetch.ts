const pages: Record<string, () => Promise<unknown>> = {
  '/reports': () => import('@/features/reports/ReportsPage'),
  '/inbox': () => import('@/features/inbox/InboxPage'),
  '/settings': () => import('@/features/settings/SettingsPage'),
  '/papers': () => import('@/features/papers/PapersPage'),
}

export function prefetchPage(path: string) {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (navigator.onLine && !connection?.saveData) void pages[path]?.().catch(() => undefined)
}
