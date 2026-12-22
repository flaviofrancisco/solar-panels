import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { kwh, type Energy, type Metric } from './api'
import { TableDetails } from './ui'
import { useChartMotion } from './hooks'
import { quietClass, tableClass, tipClass } from './styles'

interface Row {
  hour: number
  value: number | null
}

const clock = (hour: number) => `${String(hour).padStart(2, '0')}:00`
const span = (hour: number) => `${clock(hour)} to ${clock(hour + 1)}`

interface TipProps {
  active?: boolean
  payload?: readonly { payload?: Row }[]
}

function HourTip({ active, payload }: TipProps) {
  const row = payload?.[0]?.payload
  if (!active || row?.value == null) return null
  return (
    <div className={tipClass}>
      <p>{span(row.hour)}</p>
      <p>
        <strong>{kwh(row.value)}</strong>
      </p>
    </div>
  )
}

/** Energy in each hour of one day. */
export function HourChart({ energy, metric }: { energy: Energy; metric: Metric }) {
  const motion = useChartMotion()
  const values = energy.hours?.[metric] ?? []
  if (values.every((value) => value == null)) {
    return <p className={quietClass}>Your system sent no data on this day.</p>
  }
  const rows: Row[] = Array.from({ length: 24 }, (_, hour) => ({ hour, value: values[hour] ?? null }))

  return (
    <>
      <div className="plot h-60 lg:h-80">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap="12%">
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis
              dataKey="hour"
              interval="equidistantPreserveStart"
              tickFormatter={clock}
              tickLine={false}
              tickMargin={6}
              stroke="var(--axis)"
              tick={{ fill: 'var(--ink-2)' }}
            />
            <YAxis
              width={72}
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--ink-2)' }}
              tickFormatter={(value: number) =>
                `${value.toLocaleString('en', { maximumFractionDigits: 3 })} kWh`
              }
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: 'var(--grid)', fillOpacity: 0.5, stroke: 'none' }}
              content={<HourTip />}
            />
            <Bar dataKey="value" fill={`var(--color-${metric})`} radius={[4, 4, 0, 0]} {...motion} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableDetails>
          <table className={tableClass}>
            <thead>
              <tr>
                <th scope="col">Hour</th>
                <th scope="col">{metric === 'produced' ? 'Produced' : 'Used'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(
                ({ hour, value }) =>
                  value != null && (
                    <tr key={hour}>
                      <th scope="row">{span(hour)}</th>
                      <td>{kwh(value)}</td>
                    </tr>
                  ),
              )}
            </tbody>
          </table>
      </TableDetails>
    </>
  )
}
