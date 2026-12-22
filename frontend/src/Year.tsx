import { memo, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { kwh, type Day, type Metric } from './api'
import { addDays, dayOfYear, daysInYear, MONTHS, monthTotals, shortDate } from './dates'
import { cx, glass, heading } from './styles'

const BAR_FILL = { produced: 'fill-produced', consumed: 'fill-consumed' } as Record<Metric, string>

const Bars = memo(function Bars({ days, metric, best, length }: {
  days: Day[]
  metric: Metric
  best: number
  length: number
}) {
  return (
    <svg className="block size-full" viewBox={`0 0 ${length} 100`} preserveAspectRatio="none" aria-hidden="true">
      {days.map((row) => {
        const x = dayOfYear(row.date)
        const value = row[metric]
        if (value == null) return <rect key={row.date} className="gap" x={x} y={0} width={1.02} height={100} />
        const height = (value / best) * 100
        return (
          <rect key={row.date} className={cx('strip-bar', BAR_FILL[metric] ?? 'fill-produced')} x={x + 0.1} y={100 - height} width={0.8} height={height} />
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
    <section
      className="grid gap-1.5 md:grid-cols-[6.5rem_minmax(0,1fr)] md:gap-0"
      id={`year-${year}`}
      aria-label={year}
    >
      <h2 className={cx('flex items-baseline justify-between text-xl leading-snug md:block md:pt-6', heading)}>
        {year}{' '}
        <span className="font-sans text-base font-normal text-ink-2 tabular-nums md:block">
          {Math.round(total).toLocaleString('en')} kWh
        </span>
      </h2>
      <div className={cx(glass, 'overflow-hidden rounded-2xl')}>
        <div
          className="strip relative h-30 cursor-pointer touch-pan-y px-0 pt-7 md:h-34"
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
          {children && (
            <i
              className="pointer-events-none absolute inset-y-0 top-4 -ml-px w-0.5 bg-glass-ink transition-[left] duration-300 ease-out-soft before:absolute before:top-0 before:-left-1 before:size-2.5 before:rounded-full before:bg-inherit"
              style={{ left: center(selected) }}
            />
          )}
          {pointed && (
            <>
              <i
                className="pointer-events-none absolute inset-y-0 top-6 -ml-px w-0.5 bg-glass-ink/55"
                style={{ left: center(pointed) }}
              />
              <p
                className="pointer-events-none absolute top-0.5 rounded-md bg-glass-ink px-2 text-sm font-semibold whitespace-nowrap text-glass"
                style={{ left: center(pointed), translate: `-${center(pointed)} 0` }}
              >
                {describe(pointed)}
              </p>
            </>
          )}
        </div>
        <ol className="grid grid-cols-[31fr_28fr_31fr_30fr_31fr_30fr_31fr_31fr_30fr_31fr_30fr_31fr] border-t border-glass-line tabular-nums">
          {MONTHS.map((month, i) => (
            <li
              key={month}
              className="pt-1.5 pb-2 text-center leading-tight sm:border-l sm:border-glass-line sm:pl-1.5 sm:text-left sm:first:border-l-0"
            >
              <span className="block text-sm text-glass-ink-2 max-[28rem]:text-[length:0px] max-[28rem]:first-letter:text-xs">
                {month}
              </span>
              {months[i] != null && (
                <strong className="text-[0.6875rem] font-normal min-[23rem]:text-xs min-[23rem]:font-medium sm:text-base">
                  {Math.round(months[i])}
                </strong>
              )}
            </li>
          ))}
        </ol>
        {children}
      </div>
    </section>
  )
}
