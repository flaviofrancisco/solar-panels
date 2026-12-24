import type { SunDay } from './api'

/** "13 h 40 min", or "40 min" under an hour. */
export function duration(hours: number): string {
  const total = Math.round(hours * 60)
  const [h, m] = [Math.floor(total / 60), total % 60]
  if (!h) return `${m} min`
  return m ? `${h} h ${m} min` : `${h} h`
}

export const pad = (value: number) => String(value).padStart(2, '0')
export const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate()

/** The years that can be chosen, newest first: from the first saved day until today. */
export function sunYears(days: SunDay[], today: string): string[] {
  const first = Number((days[0]?.date ?? today).slice(0, 4))
  const last = Number(today.slice(0, 4))
  return Array.from({ length: last - first + 1 }, (_, i) => String(last - i))
}

/** The newest year with a saved day, so the page doesn't open on an empty January. */
export function defaultSunYear(days: SunDay[], today: string): string {
  return days.findLast((row) => row.hours != null)?.date.slice(0, 4) ?? today.slice(0, 4)
}

export function yearSummary(days: SunDay[], year: string) {
  const rows = days.filter((row) => row.date.startsWith(year) && row.hours != null)
  const total = rows.reduce((sum, row) => sum + (row.hours ?? 0), 0)
  const lit = rows.filter((row) => (row.hours ?? 0) > 0)
  const longest = lit.reduce<SunDay | null>((top, row) => (row.hours! > (top?.hours ?? 0) ? row : top), null)
  const shortest = lit.reduce<SunDay | null>((low, row) => (row.hours! < (low?.hours ?? Infinity) ? row : low), null)
  return { total, count: rows.length, longest, shortest }
}
