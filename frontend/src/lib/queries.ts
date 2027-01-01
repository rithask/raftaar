import { useRecordPreview } from './pendingChanges'
import { previewGarage, previewPapers, previewVehicle } from './recordPreview'
import { queryOptions, useInfiniteQuery, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useCallback } from 'react'
import { api } from './api'
import { monthStart } from './format'
import type { AccountView, ChannelList, DocView, FuelPrice, FuelRow, Garage, HandledPage, ImportBatch, Inbox, PushDevice, SearchHit, Integration, OdometerReading, Vehicle, VehiclePageData } from './types'

/**
 * Every piece of server data the app reads, by name: its cache key and where it comes from. A key that's a prefix
 * of another covers it too (keys.vehiclePages covers every vehicle's page).
 */
export const keys = {
  me: ['me'] as const,
  garage: ['garage'] as const,
  vehicles: ['vehicles'] as const,
  vehiclePages: ['vehicle-page'] as const,
  vehiclePage: (vehicleId: number) => ['vehicle-page', vehicleId] as const,
  /** Under the vehicle's page, so whatever refreshes the page refreshes these too. */
  olderFills: (vehicleId: number) => ['vehicle-page', vehicleId, 'older-fuel'] as const,
  odometerHistories: ['odometer'] as const,
  odometerHistory: (vehicleId: number) => ['odometer', vehicleId] as const,
  documents: ['documents'] as const,
  inbox: ['inbox'] as const,
  handled: ['inbox', 'handled'] as const, // under inbox: whatever refreshes the Inbox refreshes this too
  integrations: ['integrations'] as const,
  searches: ['search'] as const,
  imports: ['imports'] as const,
  push: ['push'] as const,
  search: (words: string) => ['search', words] as const,
  channels: ['channels'] as const,
  fuelPrices: ['fuel-prices'] as const,
  account: ['account'] as const,
  health: ['health'] as const,
}

/**
 * What a change can make out of date, for useSave and deleteWithUndo: only these are fetched again (the ones on
 * screen straight away, the rest when next shown), rather than everything.
 */
export const refresh = {
  /** A fill-up, service, reminder, expense or reading: the vehicle's page, the garage's figures, the inbox's issues, search results. */
  vehicleRecords: [keys.vehiclePages, keys.garage, keys.odometerHistories, keys.inbox, keys.searches],
  /** A paper: also the Papers page. */
  papers: [keys.vehiclePages, keys.garage, keys.documents, keys.searches],
  /** A vehicle itself (name, photo, order, removed): everywhere it's shown. */
  vehicles: [keys.vehicles, keys.garage, keys.vehiclePages, keys.documents, keys.inbox, keys.searches],
  /** Trips and suggestions sorted in the Inbox: they land on vehicles. */
  inbox: [keys.inbox, keys.garage, keys.vehiclePages],
  integrations: [keys.integrations, keys.inbox, keys.garage],
  channels: [keys.channels, keys.integrations],
  /** A device's push notifications: also whether the daily reminders have somewhere to go. */
  push: [keys.push, keys.integrations],
  fuelPrices: [keys.fuelPrices],
  account: [keys.account, keys.me],
  /** An import, or removing one: records and vehicles anywhere. */
  imported: [keys.imports, keys.vehicles, keys.garage, keys.vehiclePages, keys.documents, keys.odometerHistories, keys.inbox, keys.searches],
} satisfies Record<string, readonly QueryKey[]>

export const garageQuery = queryOptions({ queryKey: keys.garage, queryFn: ({ signal }) => api<Garage>('/garage', { signal }) })
export const vehiclePageQuery = (vehicleId: number) =>
  queryOptions({ queryKey: keys.vehiclePage(vehicleId), queryFn: ({ signal }) => api<VehiclePageData>(`/vehicles/${vehicleId}/page`, { signal }) })

export function useGarage() {
  const query = useQuery(garageQuery)
  const data = useRecordPreview(query.data, previewGarage)
  return { ...query, data }
}
export const useVehicles = () => useQuery({ queryKey: keys.vehicles, queryFn: ({ signal }) => api<Vehicle[]>('/vehicles', { signal }) })
export function useVehiclePage(vehicleId: number) {
  const query = useQuery(vehiclePageQuery(vehicleId))
  const data = useRecordPreview(query.data, previewVehicle)
  return { ...query, data }
}
export const useOdometerHistory = (vehicleId: number) =>
  useQuery({ queryKey: keys.odometerHistory(vehicleId), queryFn: ({ signal }) => api<OdometerReading[]>(`/vehicles/${vehicleId}/odometer`, { signal }) })
export function useDocuments() {
  const query = useQuery({ queryKey: keys.documents, queryFn: ({ signal }) => api<DocView[]>('/documents', { signal }) })
  const data = useRecordPreview(query.data, previewPapers)
  return { ...query, data }
}
export const useInbox = () => useQuery({ queryKey: keys.inbox, queryFn: ({ signal }) => api<Inbox>('/inbox', { signal }) })
/** Records matching {@code words} (2 letters or more), keeping the last results on screen while the next arrive. */
export const useSearch = (words: string) =>
  useQuery({
    queryKey: keys.search(words),
    queryFn: ({ signal }) => api<SearchHit[]>(`/search?q=${encodeURIComponent(words)}`, { signal }),
    enabled: words.length >= 2,
    placeholderData: (previous) => previous,
  })
export const usePush = () => useQuery({ queryKey: keys.push, queryFn: ({ signal }) => api<{ publicKey: string; devices: PushDevice[] }>('/push', { signal }) })
export const useImports = () => useQuery({ queryKey: keys.imports, queryFn: ({ signal }) => api<ImportBatch[]>('/imports', { signal }) })
/**
 * A vehicle's fill-ups older than the ones its page brings, six months at a time, fetched only once asked for
 * ({@code start}, from the Fuel tab's Show earlier months). {@code before}: the start of the oldest month the page
 * has; {@code all}: how many fill-ups there are in all, so paging stops when every one is here.
 */
export function useOlderFills(vehicleId: number, before: string | null, loaded: number, all: number) {
  const months = 6
  return useInfiniteQuery({
    queryKey: keys.olderFills(vehicleId),
    queryFn: ({ pageParam, signal }) => api<FuelRow[]>(`/vehicles/${vehicleId}/fuel?before=${encodeURIComponent(pageParam!)}&months=${months}`, { signal })
      .then((rows) => ({ rows, before: pageParam! })),
    initialPageParam: before,
    getNextPageParam: (last, pages) => {
      if (loaded + pages.reduce((total, page) => total + page.rows.length, 0) >= all) return undefined
      // the start of the oldest month in this page, or, for a page of months with none, six months further back
      return monthStart(last.rows.length ? last.rows[last.rows.length - 1].entry.filledAt : shiftMonths(last.before, -months))
    },
    enabled: false,
  })
}

const shiftMonths = (iso: string, months: number) => { const at = new Date(iso); return new Date(at.getFullYear(), at.getMonth() + months, 1).toISOString() }

/** The Inbox's Done list, a page at a time, newest first. */
export const useHandled = () =>
  useInfiniteQuery({
    queryKey: keys.handled,
    queryFn: ({ pageParam, signal }) => api<HandledPage>(`/inbox/handled${pageParam ? `?before=${encodeURIComponent(pageParam)}` : ''}`, { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next,
  })
/** {@code live}: checked every 10 seconds, for the screen that shows a sync running. */
export const useIntegrations = (live = false) =>
  useQuery({ queryKey: keys.integrations, queryFn: ({ signal }) => api<Integration[]>('/integrations', { signal }), refetchInterval: live ? 10_000 : false })
export const useChannels = () => useQuery({ queryKey: keys.channels, queryFn: ({ signal }) => api<ChannelList>('/notifications/channels', { signal }) })
export const useFuelPrices = () => useQuery({ queryKey: keys.fuelPrices, queryFn: ({ signal }) => api<FuelPrice[]>('/fuel-prices', { signal }) })
export const useAccount = () => useQuery({ queryKey: keys.account, queryFn: ({ signal }) => api<AccountView>('/account', { signal }) })
export const useHealth = () => useQuery({ queryKey: keys.health, queryFn: ({ signal }) => api<{ version: string }>('/health', { signal }), staleTime: Infinity })

/**
 * Starts loading a vehicle's page as soon as a finger or pointer lands on a link to it, so it's usually there by the
 * time the tap ends. Does nothing when it's already loaded and fresh.
 */
export function usePrefetchVehicle() {
  const queryClient = useQueryClient()
  return useCallback((vehicleId: number) => void queryClient.prefetchQuery({ ...vehiclePageQuery(vehicleId), staleTime: 30_000 }), [queryClient])
}
