import { memo, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { kwh, type Day, type Metric } from './api'
import { addDays, dayOfYear, daysInYear, MONTHS, monthTotals, shortDate } from './dates'

const Bars = memo(function Bars({ days, metric, best, length }: {
  days: Day[]
  metric: Metric
  best: number
  length: number
}) {
  return (
    <svg viewBox={`0 0 ${length} 100`} preserveAspectRatio="none" aria-hidden="true">
      {days.map((row) => {
        const x = dayOfYear(row.date)
        const value = row[metric]
        if (value == null) return <rect key={row.date} className="gap" x={x} y={0} width={1.02} height={100} />
        const height = (value / best) * 100
        return (
          <rect key={row.date} className={`bar ${metric}`} x={x + 0.1} y={100 - height} width={0.8} height={height} />
        )
      })}
    </svg>
  )
})

interface Props {
  year: string
  /** This year's days only. */
  days: Day[]
  metric: Metric
  /** Best day of all years, so every year has the same scale. */
  best: number
  selected: string
  /** Month and day under the pointer, as "-MM-DD", shown in every year. */
  hovered: string | null
  onHover: (monthDay: string | null) => void
  onSelect: (day: string) => void
  children?: ReactNode
}

/** One year of days. Selecting a day opens its details (`children`) inside this panel. */
export function Year({ year, days, metric, best, selected, hovered, onHover, onSelect, children }: Props) {
  const length = daysInYear(year)
  const first = days[0].date
  const last = days[days.length - 1].date
  const clamp = (day: string) => (day < first ? first : day > last ? last : day)
  const inYear = (monthDay: string) => year + (length === 365 ? monthDay.replace('-02-29', '-02-28') : monthDay)
  const center = (day: string) => `${((dayOfYear(day) + 0.5) / length) * 100}%`

  const values = new Map(days.map((row) => [row.date, row[metric]]))
  const describe = (day: string) => {
    const value = values.get(day)
    return `${shortDate(day)}, ${value == null ? 'no data' : kwh(value)}`
  }
  const months = monthTotals(days, metric)
  const total = months.reduce<number>((sum, value) => sum + (value ?? 0), 0)
  const current = clamp(inYear(selected.slice(4)))
  const pointed = hovered && values.has(inYear(hovered)) ? inYear(hovered) : null

  function dayAt(event: MouseEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(((event.clientX - box.left) / box.width) * length)
    return addDays(`${year}-01-01`, Math.max(0, Math.min(length - 1, index)))
  }

  function onKeyDown(event: KeyboardEvent) {
    const target = {
      ArrowLeft: addDays(current, -1),
      ArrowDown: addDays(current, -1),
      ArrowRight: addDays(current, 1),
      ArrowUp: addDays(current, 1),
      PageDown: addDays(current, -30),
      PageUp: addDays(current, 30),
      Home: first,
      End: last,
      Enter: current,
      ' ': current,
    }[event.key]
    if (!target) return
    event.preventDefault()
    onSelect(clamp(target))
  }

  return (
    <section className="year" id={`year-${year}`} aria-label={year}>
      <h2>
        {year} <span>{Math.round(total).toLocaleString('en')} kWh</span>
      </h2>
      <div className="glass">
        <div
          className="strip"
          role="slider"
          tabIndex={0}
          aria-label={`Day in ${year}`}
          aria-valuemin={0}
          aria-valuemax={days.length - 1}
          aria-valuenow={days.findIndex((row) => row.date === current)}
          aria-valuetext={describe(current)}
          onKeyDown={onKeyDown}
          onPointerMove={(event) => onHover(dayAt(event).slice(4))}
          onPointerDown={(event) => onHover(dayAt(event).slice(4))}
          // A finger can slide to the right day and lift to open it.
          onPointerUp={(event) => {
            if (event.pointerType === 'touch') onSelect(clamp(dayAt(event)))
          }}
          onPointerCancel={() => onHover(null)}
          onPointerLeave={() => onHover(null)}
          onClick={(event) => onSelect(clamp(dayAt(event)))}
        >
          <Bars days={days} metric={metric} best={best} length={length} />
          {children && <i className="marker" style={{ left: center(selected) }} />}
          {pointed && (
            <>
              <i className="pointer" style={{ left: center(pointed) }} />
              <p className="day-tip" style={{ left: center(pointed), translate: `-${center(pointed)} 0` }}>
                {describe(pointed)}
              </p>
            </>
          )}
        </div>
        <ol className="months">
          {MONTHS.map((month, i) => (
            <li key={month}>
              <span>{month}</span>
              {months[i] != null && <strong>{Math.round(months[i])}</strong>}
            </li>
          ))}
        </ol>
        {children}
      </div>
    </section>
  )
}
