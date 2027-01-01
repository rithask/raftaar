import { TripQueueProvider } from './TripQueueProvider'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes } from 'react-router-dom'
import { GaragePage } from '@/features/garage/GaragePage'
import { loadVehiclePage } from '@/features/vehicle/loadVehiclePage'
import { api } from '@/lib/api'
import { startOutbox } from '@/lib/outbox'
import { Layout } from './Layout'
import { Loading } from '@/ui'
import { keys } from '@/lib/queries'

// The garage comes with the app: it's the first screen nearly every time. The other pages are loaded when first
// opened (a few KB each), and the sign-in page only when it's needed.
const Login = lazy(() => import('@/features/auth/LoginPage').then((page) => ({ default: page.Login })))
const VehiclePage = lazy(() => loadVehiclePage().then((page) => ({ default: page.VehiclePage })))
const InboxPage = lazy(() => import('@/features/inbox/InboxPage').then((page) => ({ default: page.InboxPage })))
const PapersPage = lazy(() => import('@/features/papers/PapersPage').then((page) => ({ default: page.PapersPage })))
const SearchPage = lazy(() => import('@/features/search/SearchPage').then((page) => ({ default: page.SearchPage })))
const ReportsPage = lazy(() => import("@/features/reports/ReportsPage"))
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage').then((page) => ({ default: page.SettingsPage })))

export function App() {
  const queryClient = useQueryClient()
  const me = useQuery({ queryKey: keys.me, queryFn: ({ signal }) => api<{ username: string | null }>('/auth/me', { signal }), retry: false, staleTime: Infinity })
  useEffect(() => {
    const off = () => queryClient.setQueryData(keys.me, null)
    window.addEventListener('raftaar:unauthorized', off)
    return () => window.removeEventListener('raftaar:unauthorized', off)
  }, [queryClient])

  // fill-ups saved offline are sent once signed in (and whenever the connection comes back)
  const signedIn = !!me.data?.username
  useEffect(() => (signedIn ? startOutbox(queryClient) : undefined), [signedIn, queryClient])

  if (me.isLoading) return <Loading />
  if (!me.data?.username) return <Suspense fallback={<Loading />}><Login /></Suspense>
  return (
    <TripQueueProvider username={me.data.username}>
      <Routes>
        <Route element={<Layout username={me.data.username} />}>
          <Route index element={<GaragePage />} />
          <Route path="vehicles/:id" element={<VehiclePage />} />
          <Route path="inbox" element={<InboxPage />} />
          <Route path="papers" element={<PapersPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/:section" element={<SettingsPage />} />
          <Route path="*" element={<GaragePage />} />
        </Route>
      </Routes>
    </TripQueueProvider>
  )
}
