import { useState } from 'react'
import { readPointVisibility, savePointVisibility, defaultMapSettings, mapStorageKey, readMapSettings, isValidMapSettings, type MapSettings } from '@/lib/mapSettings'
import { Button, Card, Field, Input, Select, Toggle } from '@/ui'

export function Maps() {
  const [settings, setSettings] = useState(readMapSettings)
  const [showPoints, setShowPoints] = useState(readPointVisibility)
  const [message, setMessage] = useState('')
  function edit(change: Partial<MapSettings>) {
    setSettings({ ...settings, ...change })
    setMessage('')
  }
  function save() {
    try {
      if (settings.mode === 'osm') localStorage.removeItem(mapStorageKey)
      else localStorage.setItem(mapStorageKey, JSON.stringify(settings))
      savePointVisibility(showPoints)
      setMessage('Map saved on this browser.')
    } catch {
      setMessage('Could not save. Check browser storage permissions.')
    }
  }
  const raster = settings.mode === 'raster'
  return (
    <Card padded raised className="space-y-4">
      <Toggle checked={showPoints} onChange={visible => { setShowPoints(visible); setMessage('') }}
        label="Show GPS points" hint="Add dots along the route. You can also change this on any trip." />
      <Field label="Map provider">
        <Select value={settings.mode} onChange={event => edit({ ...defaultMapSettings, mode: event.target.value as MapSettings['mode'] })}>
          <option value="osm">OpenStreetMap · Free raster tiles</option>
          <option value="raster">Custom raster · XYZ</option>
          <option value="vector">Custom vector · MapLibre style</option>
        </Select>
      </Field>
      {settings.mode !== 'osm' && <>
        <Field label={raster ? 'HTTPS tile URL · 256 px' : 'HTTPS style JSON URL'}>
          <Input value={settings.url} onChange={event => edit({ url: event.target.value.trim() })}
            placeholder={raster ? 'https://tiles.example/{z}/{x}/{y}.png' : 'https://tiles.example/style.json'} />
        </Field>
        {raster && <Field label="Provider attribution"><Input value={settings.credit} onChange={event => edit({ credit: event.target.value })} /></Field>}
        <p className="text-sm text-stone-500">For MapTiler, include your public API key in the URL. Use only trusted providers and browser-safe keys.</p>
      </>}
      <p className="text-sm text-stone-500">Saved in this browser, including after sign-out. The provider sees your IP address and the areas you view.</p>
      <Button variant="primary" disabled={!isValidMapSettings(settings)} onClick={save}>Save map</Button>
      {message && <p role="status" className="text-sm">{message}</p>}
    </Card>
  )
}
