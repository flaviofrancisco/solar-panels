import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Energy, Metric } from './api'

const SHOWN: { key: Metric; name: string }[] = [
  { key: 'produced', name: 'Produced' },
  { key: 'consumed', name: 'Used' },
]

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

const toMinutes = (label: string) => {
  const [hours, minutes] = label.split(':').map(Number)
  return hours * 60 + minutes
}

function format(value: number | null | undefined, unit: Energy['unit']) {
  if (value == null) return 'No data'
  if (unit === 'W') {
    return value >= 1000 ? `${(value / 1000).toFixed(2)} kW` : `${Math.round(value)} W`
  }
  return `${value.toLocaleString('en', { maximumFractionDigits: value < 100 ? 2 : 0 })} kWh`
}

type Row = { x: number | string; label: string } & Partial<Record<Metric, number | null>>

interface TipProps {
  active?: boolean
  payload?: readonly { payload?: Row }[]
  shown: typeof SHOWN
  unit: Energy['unit']
}

function Tip({ active, payload, shown, unit }: TipProps) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  return (
    <div className="tip">
      <p>{row.label}</p>
      {shown.map(({ key, name }) => (
        <p key={key} className="tip-row">
          <i className={`key-line ${key}`} />
          <strong>{format(row[key], unit)}</strong> {name.toLowerCase()}
        </p>
      ))}
    </div>
  )
}

export function EnergyChart({ energy }: { energy: Energy }) {
  const shown = SHOWN.filter(({ key }) => energy.series[key]?.length)
  const isPower = energy.unit === 'W'

  if (!shown.length || !energy.labels.length) {
    return <p className="quiet">Your system sent no data on this day.</p>
  }

  const rows: Row[] = energy.labels.map((label, i) => ({
    x: isPower ? toMinutes(label) : label,
    label,
    ...Object.fromEntries(shown.map(({ key }) => [key, energy.series[key]?.[i] ?? null])),
  }))

  const peak = Math.max(...shown.flatMap(({ key }) => energy.series[key]?.map((v) => v ?? 0) ?? []))
  const powerTick = (value: number) => (peak >= 1000 ? `${value / 1000} kW` : `${value} W`)

  return (
    <>
      {shown.length > 1 && (
        <ul className="legend">
          {shown.map(({ key, name }) => (
            <li key={key}>
              <i className={`${isPower ? 'key-line' : 'key-box'} ${key}`} />
              {name}
            </li>
          ))}
        </ul>
      )}
      <div className="plot">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 24, bottom: 0, left: 0 }} barGap={2}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            {isPower ? (
              <XAxis
                dataKey="x"
                type="number"
                domain={[0, 1440]}
                ticks={[0, 360, 720, 1080, 1440]}
                interval={0}
                tickMargin={6}
                tickFormatter={clock}
                tickLine={false}
                stroke="var(--axis)"
                tick={{ fill: 'var(--ink-2)' }}
              />
            ) : (
              <XAxis dataKey="x" tickLine={false} stroke="var(--axis)" tick={{ fill: 'var(--ink-2)' }} />
            )}
            <YAxis
              width={64}
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--ink-2)' }}
              tickFormatter={(value: number) =>
                isPower ? powerTick(value) : value.toLocaleString('en')
              }
            />
            <Tooltip
              isAnimationActive={false}
              cursor={isPower ? { stroke: 'var(--axis)' } : false}
              content={<Tip shown={shown} unit={energy.unit} />}
            />
            {shown.map(({ key, name }) => {
              const common = { dataKey: key, name, isAnimationActive: false } as const
              const color = `var(--${key})`
              if (!isPower) {
                return <Bar key={key} {...common} fill={color} maxBarSize={24} radius={[4, 4, 0, 0]} />
              }
              return key === 'produced' ? (
                <Area key={key} {...common} stroke={color} strokeWidth={2} fill={color} fillOpacity={0.12} />
              ) : (
                <Line key={key} {...common} stroke={color} strokeWidth={2} dot={false} />
              )
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details>
        <summary>Show as table</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Time</th>
                {shown.map(({ key, name }) => (
                  <th scope="col" key={key}>{name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {shown.map(({ key }) => (
                    <td key={key}>{format(row[key], energy.unit)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
