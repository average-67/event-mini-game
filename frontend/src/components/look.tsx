import { api, type Call } from '@/lib/api'

type LookProps = { run: string; call: Call; open: boolean; top: number; high: number }

/** The picture a call asks about: grey or cut close, and all of it once the answer is out. */
export const Look = ({ run, call, open, top, high }: LookProps) => {
  const style = { height: high, aspectRatio: call.kind === 'skin' ? '16 / 9' : '4 / 3' }
  const image = 'absolute inset-0 size-full object-contain p-2'
  return (
    <div
      className="look pop absolute left-1/2 z-5 max-w-[calc(100vw-24px)] -translate-x-1/2"
      style={{ top: top + 12, ...style }}
    >
      <img src={api.look(run, call.number, false)} alt="The picture to look at" className={image} />
      {open && (
        <img src={api.look(run, call.number, true)} alt="" className={`${image} look-open`} />
      )}
    </div>
  )
}
