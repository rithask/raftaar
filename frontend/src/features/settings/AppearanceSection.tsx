import { useState } from 'react'
import { accents, themes, readAppearance, saveAppearance, type Appearance } from '@/lib/appearance'
import { Card, Section } from '@/ui'

export function AppearanceSection() {
  const [settings, update] = useState(readAppearance)
  function choose(next: Appearance) {
    update(next)
    saveAppearance(next)
  }

  return (
    <Card padded className="space-y-5">
      {(['theme', 'accent'] as const).map(key => (
        <Section key={key} title={key === 'theme' ? 'Theme' : 'Accent'}>
          <div className="flex flex-wrap gap-2">
            {(key === 'theme' ? themes : accents).map(option => (
              <button key={option} aria-pressed={settings[key] === option} onClick={() => choose({ ...settings, [key]: option })}
                className="rounded-full bg-stone-500/10 px-4 py-2 text-sm font-medium transition active:scale-95 aria-pressed:bg-accent aria-pressed:text-on-accent">
                {option}
              </button>
            ))}
          </div>
        </Section>
      ))}
    </Card>
  )
}
