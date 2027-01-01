import { useLocation } from 'react-router-dom'
import { ListSkeleton, Skeleton } from './feedback'

/** The same shell covers both the route download and the initial data request. */
export function PageSkeleton() {
  const { pathname } = useLocation()
  return (
    <div role="status" aria-label="Loading page" className="space-y-5">
      <Skeleton className="h-9 w-36" />
      <PageContent pathname={pathname} />
    </div>
  )
}

function PageContent({ pathname }: { pathname: string }) {
  if (pathname === '/') {
    return (
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {[1, 2].map(position => <Skeleton key={position} className="h-60 rounded-2xl" />)}
      </div>
    )
  }
  if (pathname.startsWith('/vehicles/')) {
    return (
      <>
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-10 w-full" />
        <ListSkeleton />
      </>
    )
  }
  if (pathname === '/inbox') {
    return (
      <>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-5 w-32" />
        {[1, 2, 3].map(position => <Skeleton key={position} className="h-24 rounded-2xl" />)}
      </>
    )
  }
  return <ListSkeleton rows={5} />
}
