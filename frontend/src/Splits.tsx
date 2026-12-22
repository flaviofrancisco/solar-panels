import { kwh, type Metric, type Totals } from './api'
import { useRisen } from './hooks'
import { METRIC_BG, quietClass } from './styles'

interface Part {
  name: string
  value: number
  color: Metric
}

function Split({ title, parts }: { title: string; parts: Part[] }) {
  const risen = useRisen()
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  if (total <= 0) return null
  return (
    <section>
      <h3 className="mb-3 text-lg font-bold tracking-[-0.01em]">{title}</h3>
      <div className="flex h-3 gap-1" aria-hidden="true">
        {parts.map(
          (part) =>
            part.value > 0 && (
              <span
                key={part.name}
                className={`${METRIC_BG[part.color]} min-w-0.5 basis-0 rounded-full transition-[flex-grow] duration-700 ease-out-expo`}
                style={{ flexGrow: risen ? part.value / total : 1 }}
              />
            ),
        )}
      </div>
      <ul className="mt-3 grid gap-1">
        {parts.map((part) => (
          <li key={part.name} className="grid grid-cols-[auto_1fr_auto_5.5rem] items-center tabular-nums">
            <i className={`mr-2.5 size-2.5 rounded-full ${METRIC_BG[part.color]}`} />
            <span>{part.name}</span>
            <strong className="font-semibold">{Math.round((part.value / total) * 100)}%</strong>
            <span className={`${quietClass} text-right`}>{kwh(part.value)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Splits({ totals, battery }: { totals: Totals; battery: boolean }) {
  const { produced, consumed, imported, exported } = totals
  return (
    <div className="col-span-full grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-x-12 gap-y-6 empty:hidden">
      {produced != null && exported != null && (
        <Split
          title="Where your solar went"
          parts={[
            {
              name: battery ? 'Used at home or stored' : 'Used at home',
              value: Math.max(0, produced - exported),
              color: 'produced',
            },
            { name: 'Sent to the grid', value: exported, color: 'exported' },
          ]}
        />
      )}
      {consumed != null && imported != null && (
        <Split
          title="Where your power came from"
          parts={[
            {
              name: battery ? 'Your panels and battery' : 'Your panels',
              value: Math.max(0, consumed - imported),
              color: 'produced',
            },
            { name: 'Bought from the grid', value: imported, color: 'imported' },
          ]}
        />
      )}
    </div>
  )
}
