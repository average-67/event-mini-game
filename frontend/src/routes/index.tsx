import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { Home } from '@/components/home'
import { setBooth } from '@/lib/player'

export const Route = createFileRoute('/')({
  // `/?booth=1` turns booth mode on for this browser, `/?booth=0` off
  validateSearch: (raw): { booth?: number } =>
    raw.booth === undefined ? {} : { booth: Number(raw.booth) },
  beforeLoad: ({ search }) => {
    if (search.booth !== undefined) setBooth(search.booth === 1)
  },
  component: Page,
})

const root = getRouteApi('__root__')

function Page() {
  return <Home about={root.useLoaderData()} />
}
