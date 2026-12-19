import { kwh, type Totals } from './api'

interface Part {
  name: string
  value: number
  color: string
}

function Split({ title, parts }: { title: string; parts: Part[] }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  if (total <= 0) return null
  return (
    <section>
      <h3>{title}</h3>
      <div className="split" aria-hidden="true">
        {parts.map(
          (part) =>
            part.value > 0 && (
              <span key={part.name} className={part.color} style={{ flexGrow: part.value / total }} />
            ),
        )}
      </div>
      <ul className="split-legend">
        {parts.map((part) => (
          <li key={part.name}>
            <i className={`key-box ${part.color}`} />
            <span>{part.name}</span>
            <strong>{Math.round((part.value / total) * 100)}%</strong>
            <span className="quiet">{kwh(part.value)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Splits({ totals, battery }: { totals: Totals; battery: boolean }) {
  const { produced, consumed, imported, exported } = totals
  return (
    <div className="splits">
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
