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
  const [archive, setArchive] = useState<File>()
  const [saving, setSaving] = useState(false)
  const offline = settings.mode === 'offline'
  async function remove() {
    try {
      const { removeArchive } = await import('@/lib/offlineMap')
      await removeArchive()
      if (readMapSettings().mode === 'offline') localStorage.removeItem(mapStorageKey)
      setSettings(defaultMapSettings)
      setArchive(undefined)
      setMessage('Offline map removed.')
    } catch {
      setMessage('No accessible offline map found.')
    }
  }

  async function save() {
    setSaving(true)
    try {
      if (offline && archive) {
        const { installArchive } = await import('@/lib/offlineMap')
        const installed = { ...settings, ...await installArchive(archive) }
        localStorage.setItem(mapStorageKey, JSON.stringify(installed))
        setSettings(installed)
        setArchive(undefined)
      } else if (settings.mode === 'osm') localStorage.removeItem(mapStorageKey)
      else localStorage.setItem(mapStorageKey, JSON.stringify(settings))
      savePointVisibility(showPoints)
      setMessage('Map saved on this browser.')
    } catch {
      setMessage(offline ? 'Check the archive and layer metadata, available space and browser storage support.' : 'Could not save. Check browser storage permissions.')
    } finally {
      setSaving(false)
    }
  }
  const raster = settings.mode === 'raster'
  return (
    <Card padded raised className="space-y-4">
      <Toggle checked={showPoints} onChange={visible => { setShowPoints(visible); setMessage('') }}
        label="Show GPS points" hint="Add dots along the route. You can also change this on any trip." />
      <Field label="Map provider">
        <Select disabled={saving} value={settings.mode} onChange={event => {
          setArchive(undefined)
          setSettings({ ...defaultMapSettings, mode: event.target.value as MapSettings['mode'] })
          setMessage('')
        }}>
          <option value="osm">OpenStreetMap · Free raster tiles</option>
          <option value="raster">Custom raster · XYZ</option>
          <option value="vector">Custom vector · MapLibre style</option>
          <option value="offline">Offline · Raster or vector PMTiles</option>
        </Select>
      </Field>
      {offline && <>
        <Field label="Local PMTiles archive">
          <input type="file" accept=".pmtiles" disabled={saving} className="w-full text-sm" onChange={event => setArchive(event.target.files?.[0])} />
        </Field>
        <Field label="Provider attribution"><Input value={settings.credit} onChange={event => edit({ credit: event.target.value })} /></Field>
        <p className="text-sm text-caption">Use a licensed 256 px raster or MVT archive with layer metadata. Saving replaces the previous region on this device.</p>
        <button className="text-sm text-accent-strong" disabled={saving} onClick={remove}>Remove offline map</button>
      </>}
      {!offline && settings.mode !== 'osm' && <>
        <Field label={raster ? 'HTTPS tile URL · 256 px' : 'HTTPS style JSON URL'}>
          <Input value={settings.url} onChange={event => edit({ url: event.target.value.trim() })}
            placeholder={raster ? 'https://tiles.example/{z}/{x}/{y}.png' : 'https://tiles.example/style.json'} />
        </Field>
        {raster && <Field label="Provider attribution"><Input value={settings.credit} onChange={event => edit({ credit: event.target.value })} /></Field>}
        <p className="text-sm text-stone-500">For MapTiler, include your public API key in the URL. Use only trusted providers and browser-safe keys.</p>
      </>}
      <p className="text-sm text-stone-500">Saved in this browser, including after sign-out. Online providers see your IP address and the areas you view.</p>
      <Button variant="primary" busy={saving} disabled={offline && archive ? !settings.credit.trim() : !isValidMapSettings(settings)} onClick={save}>Save map</Button>
      {message && <p role="status" className="text-sm">{message}</p>}
    </Card>
  )
}
