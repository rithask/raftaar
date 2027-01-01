import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { List } from './List'

interface HistoryListProperties<Item extends { id: number }> {
  items: Item[]
  renderRow: (item: Item) => ReactNode
}

export function HistoryList<Item extends { id: number }>(properties: HistoryListProperties<Item>) {
  const [showAll, setShowAll] = useState(false)
  if (properties.items.length <= 60 || showAll) {
    return <List>{properties.items.map(properties.renderRow)}</List>
  }
  return (
    <>
      <button className="text-xs text-accent-strong underline" onClick={() => setShowAll(true)}>
        Show all loaded rows for search and accessibility
      </button>
      <WindowedHistory {...properties} />
    </>
  )
}

function WindowedHistory<Item extends { id: number }>({ items, renderRow }: HistoryListProperties<Item>) {
  const container = useRef<HTMLDivElement>(null)
  const [scrollMargin, setScrollMargin] = useState(0)
  useLayoutEffect(() => {
    const element = container.current!
    const measure = () => setScrollMargin(element.getBoundingClientRect().top + window.scrollY)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(document.body)
    window.addEventListener('scroll', measure, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', measure)
    }
  }, [])
  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: () => 68,
    getItemKey: index => items[index].id,
    overscan: 6,
    scrollMargin,
  })

  return (
    <div ref={container} role="list" className="relative overflow-hidden rounded-2xl bg-white dark:bg-stone-900"
      style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map(row => (
        <div key={row.key} ref={virtualizer.measureElement} data-index={row.index}
          role="listitem" aria-setsize={items.length} aria-posinset={row.index + 1}
          className="absolute inset-x-0 top-0 border-b border-stone-500/10"
          style={{ transform: `translateY(${row.start - scrollMargin}px)` }}>
          {renderRow(items[row.index])}
        </div>
      ))}
    </div>
  )
}
