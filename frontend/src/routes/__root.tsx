import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { api } from '@/lib/api'

const Broken = () => (
  <main className="grid min-h-svh place-items-center p-6 text-center">
    <div className="panel max-w-md p-6">
      <h1 className="text-xl font-bold">The game server does not answer</h1>
      <p className="mt-2 text-muted">
        Start it with “uv run offmeta serve”, then load the page again.
      </p>
      <button type="button" className="btn mt-4" onClick={() => window.location.reload()}>
        Load again
      </button>
    </div>
  </main>
)

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // the worlds, their colours and the ranks: every page needs them
  loader: ({ context }) =>
    context.queryClient.fetchQuery({
      queryKey: ['worlds'],
      queryFn: api.worlds,
      staleTime: 60_000,
    }),
  component: Outlet,
  errorComponent: Broken,
})
