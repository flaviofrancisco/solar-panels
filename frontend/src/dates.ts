import type { Day, Metric } from './api'

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const DAY_MS = 86_400_000

// Dates are ISO strings handled in UTC, so no time zone can shift them.
const parse = (day: string) => Date.parse(`${day}T00:00:00Z`)

export const addDays = (day: string, by: number) =>
  new Date(parse(day) + by * DAY_MS).toISOString().slice(0, 10)

export const dayOfYear = (day: string) => Math.round((parse(day) - parse(`${day.slice(0, 4)}-01-01`)) / DAY_MS)

export const daysInYear = (year: string) => dayOfYear(`${year}-12-31`) + 1

const formatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', ...options })
  return (day: string) => format.format(parse(day))
}

export const fullDate = formatter({ weekday: 'long', month: 'long', year: 'numeric' })
export const plainDate = formatter({ month: 'long', year: 'numeric' })
export const dayAndMonth = formatter({ month: 'long' })
export const shortDate = formatter({ month: 'short' })

/** Average of the two weeks around this date in the other years. */
export function usual(days: Day[], metric: Metric, day: string): number | null {
  const target = dayOfYear(day)
  const values = days
    .filter((row) => {
      const gap = Math.abs(dayOfYear(row.date) - target)
      return row.date.slice(0, 4) !== day.slice(0, 4) && Math.min(gap, 365 - gap) <= 7
    })
    .map((row) => row[metric])
    .filter((value) => value != null)
  return values.length < 5 ? null : values.reduce((sum, value) => sum + value, 0) / values.length
}

/** Twelve sums for the days of one year. Months without data are null. */
export function monthTotals(days: Day[], metric: Metric): (number | null)[] {
  const months = Array<number | null>(12).fill(null)
  for (const row of days) {
    const value = row[metric]
    const month = Number(row.date.slice(5, 7)) - 1
    if (value != null) months[month] = (months[month] ?? 0) + value
  }
  return months
}

/** Compares this year with the same part of last year. Null without a full year to compare to. */
export function samePeriod(years: [string, Day[]][], metric: Metric, today: string) {
  const [current, previous] = years
  if (!current || !previous || previous[1][0].date.slice(5) !== '01-01') return null
  const total = (days: Day[]) =>
    days.reduce((sum, row) => (row.date.slice(5) <= today.slice(5) ? sum + (row[metric] ?? 0) : sum), 0)
  const before = total(previous[1])
  if (!before) return null
  return { year: current[0], previous: previous[0], now: total(current[1]), before }
}

export function bestMonth(years: [string, Day[]][], metric: Metric) {
  let best = { name: '', total: 0 }
  for (const [year, days] of years) {
    monthTotals(days, metric).forEach((value, i) => {
      if ((value ?? 0) > best.total) best = { name: `${MONTH_NAMES[i]} ${year}`, total: value ?? 0 }
    })
  }
  return best
}
