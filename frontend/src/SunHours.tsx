import { useId, useState } from 'react'
import type { SunDay } from './api'
import { daysInMonth, duration, pad, sunYears, yearSummary } from './sun'
import { fullDate, MONTH_NAMES, MONTHS } from './dates'
import { Icon } from './ui'
import { controlClass, cx, quietClass, sectionClass, tableClass } from './styles'

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
const stickyCell = 'sticky left-0 z-[1] bg-page pr-3! text-left!'
const cellClass = 'block min-h-9 w-full rounded-md px-1 font-medium tabular-nums'

/**
 * Heat map color of a day: the longer the output, the closer to the full production color. The
 * scale runs from the shortest to the longest day, because every day has some hours of light.
 */
function heat(hours: number, low: number, high: number) {
  const share = high > low ? (hours - low) / (high - low) : 1
  const strength = Math.round(10 + 90 * Math.max(0, share))
  return {
    background: `color-mix(in oklab, var(--color-produced) ${strength}%, var(--well))`,
    color: strength < 45 ? 'var(--ink)' : '#000',
  }
}

interface Props {
  /** Every saved day since installation, oldest first. */
  days: SunDay[]
  year: string
  today: string
  onYear: (year: string) => void
  onOpenDay: (day: string) => void
}

/** Hours from the first to the last output of each day: days in rows, months in columns. */
export function SunHours({ days, year, today, onYear, onOpenDay }: Props) {
  const selectId = useId()
  const byDate = new Map(days.map((row) => [row.date, row]))
  const lit = days.filter((row) => (row.hours ?? 0) > 0).map((row) => row.hours!)
  // One scale for all years, so switching years compares them.
  const low = lit.length ? Math.min(...lit) : 0
  const high = lit.length ? Math.max(...lit) : 1
  const summary = yearSummary(days, year)
  const [pointed, setPointed] = useState<string | null>(null)
  const shown = pointed ?? summary.longest?.date ?? null
  const shownRow = shown ? byDate.get(shown) : undefined

  const y = Number(year)
  const first = days[0]?.date ?? today
  const months = MONTHS.map((_, month) => {
    const dates = DAYS.map((day) =>
      day <= daysInMonth(y, month) ? `${year}-${pad(month + 1)}-${pad(day)}` : null,
    )
    const rows = dates.flatMap((date) => (date && byDate.get(date)?.hours != null ? [byDate.get(date)!] : []))
    const total = rows.reduce((sum, row) => sum + (row.hours ?? 0), 0)
    return { dates, total, count: rows.length }
  })
  // Days that could have data but aren't saved yet.
  const expected = months.flatMap(({ dates }) => dates).filter((date) => date && date >= first && date < today)
  const unsaved = expected.filter((date) => !byDate.has(date!)).length

  return (
    <div className={cx(sectionClass, 'gap-6')}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="flex items-center gap-3">
          <label htmlFor={selectId} className="font-semibold">
            Year
          </label>
          <span className="relative inline-flex">
            <select
              id={selectId}
              value={year}
              onChange={(event) => {
                setPointed(null)
                onYear(event.target.value)
              }}
              className={cx(controlClass, 'appearance-none pr-10 pl-4 tabular-nums')}
            >
              {sunYears(days, today).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <Icon name="down" className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink-2" />
          </span>
        </div>
        {lit.length > 0 && (
          <div className="flex items-center gap-2.5 text-sm text-ink-2" aria-hidden="true">
            <span className="tabular-nums">{duration(low)}</span>
            <i
              className="block h-3 w-32 rounded-full"
              style={{
                background:
                  'linear-gradient(to right, color-mix(in oklab, var(--color-produced) 10%, var(--well)), var(--color-produced))',
              }}
            />
            <span className="tabular-nums">{duration(high)}</span>
          </div>
        )}
      </div>

      <p aria-live="polite" className="min-h-[1.45em] text-ink-2">
        {shown && shownRow?.hours != null ? (
          <>
            <strong className="font-semibold text-ink">{fullDate(shown)}</strong>
            {shownRow.first
              ? `: from ${shownRow.first} to ${shownRow.last}, ${duration(shownRow.hours)}.`
              : ': no output that day.'}
            {pointed === null && ' The longest of the year.'}
          </>
        ) : (
          'Point at a day to see when its output started and ended.'
        )}
      </p>

      <div className="overflow-x-auto" onMouseLeave={() => setPointed(null)}>
        <table
          className={cx(
            tableClass,
            'min-w-[46rem] table-fixed border-separate border-spacing-0.5 [&_:is(th,td)]:p-0 [&_:is(th,td)]:text-center',
            '[&_tbody_th]:font-semibold [&_tbody_th]:text-ink-2 [&_tfoot_:is(th,td)]:pt-2 [&_tfoot_td]:font-semibold',
          )}
        >
          <caption className="sr-only">
            Hours from the first to the last output of each day in {year}. Select a day to open it.
          </caption>
          <thead>
            <tr>
              <th scope="col" className={cx(stickyCell, 'w-14')}>
                Day
              </th>
              {MONTHS.map((month, i) => (
                <th scope="col" key={month}>
                  <abbr title={MONTH_NAMES[i]} className="no-underline">
                    {month}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day, row) => (
              <tr key={day}>
                <th scope="row" className={stickyCell}>
                  {day}
                </th>
                {months.map(({ dates }, month) => {
                  const date = dates[row]
                  if (!date || date < first || date >= today) return <td key={month} />
                  const saved = byDate.get(date)
                  if (!saved || saved.hours == null) {
                    return (
                      <td key={month}>
                        <span
                          className={cx(cellClass, 'grid place-items-center bg-well text-ink-2/60')}
                          aria-label={`${fullDate(date)}: ${saved ? 'no data from your system' : 'not saved yet'}`}
                        >
                          {saved ? '–' : ''}
                        </span>
                      </td>
                    )
                  }
                  return (
                    <td key={month}>
                      <button
                        style={saved.hours > 0 ? heat(saved.hours, low, high) : { background: 'var(--well)' }}
                        aria-label={`${fullDate(date)}, ${
                          saved.first ? `${duration(saved.hours)}, from ${saved.first} to ${saved.last}` : 'no output'
                        }. Open this day`}
                        onMouseEnter={() => setPointed(date)}
                        onFocus={() => setPointed(date)}
                        onClick={() => onOpenDay(date)}
                        className={cx(
                          cellClass,
                          'transition duration-150 ease-out-soft hover:shadow-[inset_0_0_0_2px_var(--ink)] active:scale-95',
                          'focus-visible:shadow-[inset_0_0_0_5px_var(--page)] focus-visible:outline-offset-[-3px]',
                          date === shown && pointed === null && 'shadow-[inset_0_0_0_2px_var(--ink)]',
                        )}
                      >
                        {saved.hours.toFixed(1)}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className={cx(stickyCell, 'font-semibold')}>
                Total
              </th>
              {months.map(({ total, count }, i) => (
                <td key={MONTHS[i]}>{count ? Math.round(total).toLocaleString('en') : ''}</td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={cx(stickyCell, 'font-normal text-ink-2')}>
                A day
              </th>
              {months.map(({ total, count }, i) => (
                <td key={MONTHS[i]} className="text-ink-2">
                  {count ? (total / count).toFixed(1) : ''}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="grid gap-2">
        <p className={quietClass}>
          Hours run from the first to the last reading with any output, so they follow the length of the day
          and shorten when mornings or evenings are dark. Totals are in hours.
        </p>
        {unsaved > 0 && (
          <p className={quietClass}>
            {unsaved.toLocaleString('en')} of {expected.length.toLocaleString('en')} days in {year} aren't saved
            yet and have empty cells. The background sync adds them, newest first, without extra requests.
          </p>
        )}
      </div>
    </div>
  )
}
