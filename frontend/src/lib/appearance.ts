export const themes = ['System', 'Light', 'Dark'] as const
export const accents = ['Graphite', 'Indigo', 'Teal', 'Berry'] as const
export type Appearance = { theme: typeof themes[number]; accent: typeof accents[number] }
const systemDark = matchMedia('(prefers-color-scheme: dark)')
const storageKey = 'raftaar.appearance'

export function readAppearance(): Appearance {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (themes.includes(saved?.theme) && accents.includes(saved?.accent)) return saved
  } catch { /* Storage is optional. */ }
  return { theme: 'System', accent: 'Graphite' }
}

function applyAppearance({ theme, accent }: Appearance) {
  const dark = theme === 'System' ? systemDark.matches : theme === 'Dark'
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.documentElement.dataset.accent = accent
}

export function saveAppearance(settings: Appearance) {
  applyAppearance(settings)
  try { localStorage.setItem(storageKey, JSON.stringify(settings)) } catch { /* Keep session choice. */ }
}

applyAppearance(readAppearance())
systemDark.addEventListener('change', () => applyAppearance(readAppearance()))
