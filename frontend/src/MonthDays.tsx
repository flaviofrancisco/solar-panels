import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { kwh, type Day, type Metric } from './api'
import { fullDate, MONTH_NAMES } from './dates'

interface Row {
  day: number
  /** Null when the system sent nothing, missing when the day isn't part of the history. */
  value?: number | null
  gap?: number
}

interface TipProps {
  active?: boolean
  payload?: readonly { payload?: Row }[]
  month: string
  today: string
}

function DayTip({ active, payload, month, today }: TipProps) {
  const row = payload?.[0]?.payload
  if (!active || !row || row.value === undefined) return null
  const date = `${month}-${String(row.day).padStart(2, '0')}`
  return (
    <div className="tip">
      <p>{fullDate(date)}</p>
      <p>
        <strong>{row.value === null ? 'No data' : kwh(row.value)}</strong>
        {date === today && row.value !== null && ' so far'}
      </p>
    </div>
  )
}

/** Round axis values from 0 up to at least `most`. */
function axisTicks(most: number): number[] {
  const unit = 10 ** Math.floor(Math.log10(most / 4))
  const step = [1, 2, 5, 10].map((size) => size * unit).find((size) => size * 5 >= most) ?? most
  return Array.from({ length: Math.ceil(most / step) + 1 }, (_, i) => i * step)
}

interface Props {
  /** The month to show, as "YYYY-MM". */
  month: string
  /** Every day since installation, oldest first. */
  days: Day[]
  metric: Metric
  today: string
  onChange: (month: string) => void
  onSelectDay: (day: string) => void
  onClose: () => void
}

/** The days of one month. The scale fits this month in all years, so the same month can be compared. */
export function MonthDays({ month, days, metric, today, onChange, onSelectDay, onClose }: Props) {
  const months = [...new Set(days.map((row) => row.date.slice(0, 7)))]
  const index = months.indexOf(month)
  const shown = days.filter((row) => row.date.startsWith(month))
  const reported = shown.map((row) => row[metric]).filter((value) => value != null)
  const total = reported.reduce((sum, value) => sum + value, 0)
  const most = Math.max(
    1,
    ...days.filter((row) => row.date.slice(5, 7) === month.slice(5)).map((row) => row[metric] ?? 0),
  )

  const ticks = axisTicks(most)
  const top = ticks[ticks.length - 1]

  const [year, number] = month.split('-').map(Number)
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate()
  const rows: Row[] = Array.from({ length }, (_, i) => ({ day: i + 1 }))
  for (const row of shown) {
    const target = rows[Number(row.date.slice(8)) - 1]
    target.value = row[metric] ?? null
    if (target.value === null) target.gap = top
  }

  return (
    <>
      <div className="month-head">
        <button onClick={onClose}>‹ All months</button>
        <h2 aria-live="polite">
          {MONTH_NAMES[number - 1]} {year}
          <span>
            {reported.length
              ? `${kwh(total)}, ${kwh(total / reported.length)} a day on average`
              : 'No data'}
          </span>
        </h2>
        <div className="group" role="group" aria-label="Month">
          <button aria-label="Previous month" disabled={index <= 0} onClick={() => onChange(months[index - 1])}>
            ‹
          </button>
          <button
            aria-label="Next month"
            disabled={index >= months.length - 1}
            onClick={() => onChange(months[index + 1])}
          >
            ›
          </button>
        </div>
      </div>
      <div className="plot">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
            barCategoryGap="12%"
            className="zoomable"
            onClick={({ activeTooltipIndex }) => {
              const row = activeTooltipIndex == null ? undefined : rows[Number(activeTooltipIndex)]
              if (row?.value != null) onSelectDay(`${month}-${String(row.day).padStart(2, '0')}`)
            }}
          >
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis
              dataKey="day"
              interval="equidistantPreserveStart"
              tickLine={false}
              tickMargin={6}
              stroke="var(--axis)"
              tick={{ fill: 'var(--ink-2)' }}
            />
            <YAxis
              width={48}
              domain={[0, top]}
              ticks={ticks}
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--ink-2)' }}
              tickFormatter={(value: number) => value.toLocaleString('en', { maximumFractionDigits: 1 })}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: 'var(--grid)', fillOpacity: 0.5, stroke: 'none' }}
              content={<DayTip month={month} today={today} />}
            />
            <Bar dataKey="value" stackId="day" fill={`var(--${metric})`} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="gap" stackId="day" fill="var(--grid)" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="quiet">Select a day to see its hours.</p>
      <details>
        <summary>Show as table</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">{metric === 'produced' ? 'Produced' : 'Used'}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.date}>
                  <th scope="row">
                    {row[metric] == null ? (
                      fullDate(row.date)
                    ) : (
                      <button className="link" onClick={() => onSelectDay(row.date)}>
                        {fullDate(row.date)}
                      </button>
                    )}
                  </th>
                  <td>{row[metric] == null ? 'No data' : kwh(row[metric])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
