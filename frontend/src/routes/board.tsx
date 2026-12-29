import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { BoardView } from '@/components/board'

export const Route = createFileRoute('/board')({ component: Page })

const root = getRouteApi('__root__')

function Page() {
  return <BoardView about={root.useLoaderData()} />
}
