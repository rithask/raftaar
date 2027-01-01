import { Command } from '@phosphor-icons/react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { GarageCard } from '@/lib/types'
import { BottomSheet } from '@/ui/BottomSheet'
import { cx } from '@/ui'

interface Destination { label: string; to: string }

export function CommandPalette({ pages, vehicles, className, labelClass }: {
  pages: readonly Destination[]
  vehicles: GarageCard[]
  className: string
  labelClass: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const navigate = useNavigate()

  function search(value: string) {
    setQuery(value)
    setSelected(0)
  }

  function show() {
    search('')
    setOpen(true)
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k' || document.querySelector('dialog[open]')) return
      event.preventDefault()
      show()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  const commands = [...pages, { label: 'Search records', to: '/search' },
    ...vehicles.filter(card => !card.vehicle.archived).flatMap(({ vehicle }) => {
      const destination = '/vehicles/' + vehicle.id
      return [
        { label: vehicle.name, to: destination },
        { label: 'Add fuel · ' + vehicle.name, to: destination + '?open=new-fuel:0' },
        { label: 'Add expense · ' + vehicle.name, to: destination + '?open=new-expense:0' },
      ]
    })].filter(command => command.label.toLowerCase().includes(query.toLowerCase().trim()))

  function choose(command: Destination) {
    setOpen(false)
    navigate(command.to)
  }

  return <>
    <button className={className} onClick={show} title="Commands (Ctrl / ⌘ K)" aria-label="Commands">
      <Command size={20} /><span className={labelClass}>Commands · ⌘ K</span>
    </button>
    <AnimatePresence>
      {open && <BottomSheet label="Commands" onClose={() => setOpen(false)}>
        <div className="space-y-2 p-4">
          <input autoFocus aria-label="Find a command" placeholder="Find a page, vehicle or action" value={query}
            className="w-full rounded-xl bg-stone-500/10 p-3" onChange={event => search(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && commands[selected]) choose(commands[selected])
              if (!commands.length || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
              event.preventDefault()
              const index = (selected + (event.key === 'ArrowDown' ? 1 : -1) + commands.length) % commands.length
              setSelected(index)
              document.getElementById('command-' + index)?.scrollIntoView({ block: 'nearest' })
            }} />
          <div className="max-h-[45dvh] overflow-auto">
            {!commands.length && <p className="p-3 text-sm text-caption">No matching commands</p>}
            {commands.map((command, index) => (
              <motion.button key={command.to} id={'command-' + index} whileTap={{ scale: 0.98 }}
                className={cx('block w-full rounded-xl p-3 text-left text-sm hover:bg-stone-500/10', index === selected && 'bg-accent-soft text-accent-strong')}
                onClick={() => choose(command)}>{command.label}</motion.button>
            ))}
          </div>
        </div>
      </BottomSheet>}
    </AnimatePresence>
  </>
}
