import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { amount, kwh, type Day, type Energy, type Metric, type Result } from './api'
import { dayAndMonth, MONTH_NAMES, MONTHS, monthTotals } from './dates'
import { DayHours, type DayTab } from './DayHours'
import { MonthDays } from './MonthDays'

interface Props {
  /** Newest year first, as the day view shows them. */
  years: [string, Day[]][]
  metric: Metric
  today: string
}

const sum = (values: (number | null)[]) => values.reduce<number>((total, value) => total + (value ?? 0), 0)
const round = (value: number) => Math.round(value).toLocaleString('en')

/** The newest year has the full color and older years fade, so the order is visible. */
const shade = (metric: Metric, index: number, count: number) => {
  const strength = count < 2 ? 100 : 45 + (55 * index) / (count - 1)
  return `color-mix(in oklab, var(--${metric}) ${strength}%, var(--glass))`
}

/**
 * Heat map color of a month: the more energy, the closer to the full color of the metric.
 * The text turns black where white would drop below a contrast of 4.5.
 */
const heat = (metric: Metric, value: number, most: number) => {
  const strength = Math.round(8 + 92 * (value / most))
  return {
    background: `color-mix(in oklab, var(--${metric}) ${strength}%, var(--glass))`,
    color: strength < (metric === 'produced' ? 51 : 66) ? '#fff' : '#000',
  }
}

interface TipProps {
  active?: boolean
  payload?: readonly { payload?: { month: number } }[]
  series: { year: string; months: (number | null)[]; color: string }[]
}

function MonthTip({ active, payload, series }: TipProps) {
  const month = payload?.[0]?.payload?.month
  if (!active || month === undefined) return null
  return (
    <div className="tip">
      <p>{MONTH_NAMES[month]}</p>
      {series.map(({ year, months, color }) => {
        const value = months[month]
        return (
          <p key={year}>
            <i className="key-box" style={{ background: color }} />
            <strong>{value == null ? 'No data' : kwh(value)}</strong> in {year}
          </p>
        )
      })}
    </div>
  )
}

interface TickProps {
  x?: number | string
  y?: number | string
  width?: number | string
  payload?: { value: number }
}

/** Month name, or only its first letter when the axis is too narrow for names. */
function MonthTick({ x, y, width, payload }: TickProps) {
  const name = MONTHS[payload?.value ?? 0]
  return (
    <text x={x} y={y} dy="0.71em" textAnchor="middle" fill="var(--ink-2)">
      {Number(width) / 12 < 32 ? name[0] : name}
    </text>
  )
}

interface MonthsProps extends Props {
  /** The day selected in the app, and its data. */
  day: string
  energy: Result<Energy>
  /** The energy is still that of the previous day. */
  waiting: boolean
  onSelectDay: (day: string) => void
}

export function MonthsByYear({ years, metric, today, day, energy, waiting, onSelectDay }: MonthsProps) {
  /** The month whose days are shown, as "YYYY-MM". */
  const [zoomed, setZoomed] = useState<string | null>(null)
  /** Whether the hours of the selected day are shown instead of the month. */
  const [dayOpen, setDayOpen] = useState(false)
  const [dayTab, setDayTab] = useState<DayTab>('hours')
  const allDays = [...years].reverse().flatMap(([, days]) => days)
  const series = [...years].reverse().map(([year, days], i) => ({
    year,
    months: monthTotals(days, metric),
    color: shade(metric, i, years.length),
  }))
  const most = Math.max(1, ...series.flatMap(({ months }) => months.map((value) => value ?? 0)))
  const rows = MONTHS.map((_, month) => ({ month }))
  const monthKey = (year: string, month: number) => `${year}-${String(month + 1).padStart(2, '0')}`

  function openDay(next: string) {
    onSelectDay(next)
    setZoomed(next.slice(0, 7))
    setDayOpen(true)
  }

  /** A click beside the bars opens the newest year that has this month. */
  function zoomNewest(month: number) {
    const newest = series.findLast(({ months }) => months[month] != null)
    if (newest) setZoomed(monthKey(newest.year, month))
  }

  const missing = years.flatMap(([, days]) => days).filter((row) => row[metric] == null && row.date !== today)

  return (
    <div className="glass view">
      {zoomed && dayOpen ? (
        <DayHours
          day={day}
          days={allDays}
          metric={metric}
          today={today}
          energy={energy}
          waiting={waiting}
          tab={dayTab}
          onTab={setDayTab}
          onChange={openDay}
          onClose={() => {
            document.getElementById(`month-${zoomed}`)?.focus({ preventScroll: true })
            setDayOpen(false)
          }}
        />
      ) : zoomed ? (
        <MonthDays
          month={zoomed}
          days={allDays}
          metric={metric}
          today={today}
          onChange={setZoomed}
          onSelectDay={openDay}
          onClose={() => {
            // The button that closes the month disappears, so move the focus to the month's number.
            document.getElementById(`month-${zoomed}`)?.focus({ preventScroll: true })
            setZoomed(null)
          }}
        />
      ) : (
        <>
          <ul className="legend">
            {series.map(({ year, color }) => (
              <li key={year}>
                <i className="key-box" style={{ background: color }} />
                {year}
              </li>
            ))}
          </ul>
          <div className="plot">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rows}
                margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
                barGap={2}
                barCategoryGap="18%"
                className="zoomable"
                onClick={({ activeTooltipIndex }) => {
                  if (activeTooltipIndex != null) zoomNewest(Number(activeTooltipIndex))
                }}
              >
                <CartesianGrid vertical={false} stroke="var(--grid)" />
                <XAxis
                  dataKey="month"
                  interval={0}
                  tickLine={false}
                  tickMargin={6}
                  stroke="var(--axis)"
                  tick={MonthTick}
                />
                <YAxis
                  width={48}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--ink-2)' }}
                  tickFormatter={(value: number) => value.toLocaleString('en')}
                />
                <Tooltip isAnimationActive={false} cursor={{ fill: 'var(--grid)', fillOpacity: 0.5, stroke: 'none' }} content={<MonthTip series={series} />} />
                {series.map(({ year, months, color }) => (
                  <Bar
                    key={year}
                    name={year}
                    dataKey={(row: { month: number }) => months[row.month]}
                    fill={color}
                    maxBarSize={24}
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                    onClick={(_, month, event) => {
                      event.stopPropagation()
                      setZoomed(monthKey(year, month))
                    }}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="quiet">Select a month to see its days.</p>
        </>
      )}
      <div className="scroll">
        <table className="by-month">
          <thead>
            <tr>
              <th scope="col">kWh</th>
              {MONTHS.map((month) => (
                <th scope="col" key={month}>
                  {month}
                </th>
              ))}
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {[...series].reverse().map(({ year, months }) => (
              <tr key={year}>
                <th scope="row">{year}</th>
                {months.map((value, i) => (
                  <td key={MONTHS[i]}>
                    {value != null && (
                      <button
                        id={`month-${monthKey(year, i)}`}
                        aria-label={`${MONTH_NAMES[i]} ${year}, ${round(value)} kWh, show days`}
                        style={heat(metric, value, most)}
                        aria-pressed={zoomed === monthKey(year, i)}
                        onClick={() => {
                          setZoomed(monthKey(year, i))
                          setDayOpen(false)
                        }}
                      >
                        {round(value)}
                      </button>
                    )}
                  </td>
                ))}
                <td>{round(sum(months))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {missing.length > 0 && <p className="quiet">{describeMissing(missing)}</p>}
    </div>
  )
}

function describeMissing(days: Day[]): string {
  const months = new Map<string, number>()
  for (const { date } of days) months.set(date.slice(0, 7), (months.get(date.slice(0, 7)) ?? 0) + 1)
  const parts = [...months].map(
    ([month, count]) => `${count} in ${MONTH_NAMES[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`,
  )
  const list = new Intl.ListFormat('en', { type: 'conjunction' }).format(parts)
  return `Totals leave out the days when your system sent no data: ${list}.`
}

export function YearByYear({ years, metric, today }: Props) {
  const rows = years.map(([year, days]) => {
    const months = monthTotals(days, metric)
    const best = Math.max(...months.map((value) => value ?? 0))
    const notes = [
      days[0].date.slice(5) !== '01-01' && `from ${dayAndMonth(days[0].date)}`,
      today.startsWith(year) && 'so far',
    ].filter(Boolean)
    return {
      year,
      note: notes.join(', '),
      total: sum(months),
      best: best > 0 ? `${MONTH_NAMES[months.indexOf(best)]}, ${amount(best)}` : '',
      reported: days.filter((row) => row[metric] != null).length,
    }
  })
  const most = Math.max(...rows.map((row) => row.total), 1)

  return (
    <div className="glass view">
      <div className="scroll">
        <table className="by-year">
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col" colSpan={2}>
                kWh
              </th>
              <th scope="col" className="extra">
                Best month
              </th>
              <th scope="col" className="extra">
                Days with data
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ year, note, total, best, reported }) => (
              <tr key={year}>
                <th scope="row">
                  <strong>{year}</strong>
                  {note && <span>{note}</span>}
                </th>
                <td className="track">
                  <i className={metric} style={{ width: `${(total / most) * 100}%` }} />
                </td>
                <td>
                  <strong>{round(total)}</strong>
                </td>
                <td className="extra">{best}</td>
                <td className="extra">{reported}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
