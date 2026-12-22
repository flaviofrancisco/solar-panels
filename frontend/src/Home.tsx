import { useEffect, useState } from 'react'
import type { View } from './App'
import { kwh, useApi, watts, type Day, type Energy, type Overview } from './api'
import { addDays, MONTH_NAMES, usual } from './dates'
import { Arc, Stars } from './Sky'
import { Icon } from './ui'
import { useRisen } from './hooks'
import { cx, glass, heading } from './styles'

const DAY_MS = 86_400_000

/** The current time, updated every minute so that the sun moves and sets on a page left open. */
function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

/**
 * Share of the daylight that has passed, or null at night. Compares the time of day only,
 * because a page left open keeps the sun times of an older day.
 */
function daylight({ rise, set }: { rise: string; set: string }, now: number) {
  const start = Date.parse(rise)
  const sinceSunrise = (((now - start) % DAY_MS) + DAY_MS) % DAY_MS
  const length = Date.parse(set) - start
  return sinceSunrise > length ? null : sinceSunrise / length
}

/** "08:46" from a time in the system's zone, rounded to 10 minutes because it is an estimate. */
function roughTime(time: string) {
  const minutes = Math.round((Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16))) / 10) * 10
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** The newest power reading of a day, in W. */
function lastReading(energy: Energy | undefined) {
  const values = energy?.unit === 'W' ? (energy.series.produced ?? []) : []
  const index = values.findLastIndex((value) => value != null)
  return index < 0 ? null : { value: values[index] ?? 0, time: energy!.labels[index] }
}

const total = (days: Day[]) => days.reduce((sum, row) => sum + (row.produced ?? 0), 0)

/** A bar that fills to `share` (0 to 1) once the page has opened. */
function Meter({ share }: { share: number }) {
  const risen = useRisen()
  return (
    <div className="my-2 h-2 overflow-hidden rounded-full bg-glass-line" aria-hidden="true">
      <i
        className="block h-full rounded-full bg-produced transition-[width] duration-[1.4s] ease-out-soft"
        style={{ width: `${risen ? Math.min(1, share) * 100 : 0}%` }}
      />
    </div>
  )
}

interface OpenProps {
  name: string
  period: string
  value: string
  /** Heights of the bars in the small picture. */
  bars: number[]
  onClick: () => void
}

function OpenButton({ name, period, value, bars, onClick }: OpenProps) {
  const most = Math.max(...bars, 0.001)
  return (
    <button
      className={cx(
        'group grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border border-line bg-control p-3 text-left',
        'transition duration-200 ease-out-soft hover:border-ink-2 active:scale-[0.985]',
      )}
      onClick={onClick}
    >
      <span className="flex h-16 items-end gap-0.5 rounded-xl bg-glass p-2" aria-hidden="true">
        {bars.map((bar, i) => (
          <i key={i} className="min-h-px flex-1 rounded-t-[1px] bg-produced" style={{ height: `${(bar / most) * 100}%` }} />
        ))}
      </span>
      <span className="min-w-0">
        <strong className={cx('block text-xl leading-snug', heading)}>{name}</strong>
        <span className="text-ink-2">
          {period} <b className="font-semibold whitespace-nowrap text-ink">{value}</b>
        </span>
      </span>
      <Icon
        name="right"
        className="text-ink-2 transition-transform duration-200 ease-out-soft group-hover:translate-x-1 group-hover:text-ink"
      />
    </button>
  )
}

const readoutClass = cx(glass, 'grid content-end gap-1 rounded-3xl p-5 text-glass-ink-2 sm:p-6')
const figureClass = cx(heading, 'text-[clamp(1.75rem,1.3rem+1.6vw,2.75rem)] leading-tight text-glass-ink tabular-nums')

interface Props {
  overview: Overview
  days: Day[]
  refresh: number
  busy: boolean
  onOpen: (view: View) => void
}

export function Home({ overview, days, refresh, busy, onOpen }: Props) {
  const { today, sun, system } = overview
  const now = useNow()
  const energy = useApi<Energy>(`/api/energy?period=day&day=${today}`, refresh)
  const reading = lastReading(energy.data)
  // Without sun times, the panels themselves tell whether there is light, and the sun stays at its top.
  const progress = sun ? daylight(sun, now) : reading?.value === 0 ? null : 0.5
  const dark = progress === null
  const capacity = system.capacity_kw
  const share = !dark && reading && capacity ? reading.value / (capacity * 1000) : null
  const level = Math.min(1, share ?? 0)

  const year = today.slice(0, 4)
  const month = today.slice(0, 7)
  const monthName = MONTH_NAMES[Number(today.slice(5, 7)) - 1]
  const produced = (date: string) => days.find((row) => row.date === date)?.produced
  const energyToday = produced(today)
  const yesterday = produced(addDays(today, -1))
  const expected = usual(days, 'produced', today)
  const years = [...new Set(days.map((row) => row.date.slice(0, 4)))]
  const during = (period: string) => days.filter((row) => row.date.startsWith(period))

  let power = '…'
  let note = 'Loading the last reading…'
  if (dark) {
    power = '0 W'
    note = sun ? `It's night. The sun is back around ${roughTime(sun.rise)}.` : "It's dark at your panels."
  } else if (reading) {
    power = watts(reading.value)
    note = `Measured at ${reading.time}.`
  } else if (energy.error) {
    power = 'No data'
    note = energy.error
  } else if (energy.data) {
    power = 'No data'
    note =
      energy.data.unit === 'W'
        ? 'Your system sent no reading yet today.'
        : 'Systems with several meters or storage units only report energy by hour.'
  }

  // The sky gets bluer with the output, and warmer near the horizon while the sun is low.
  const sky = `color-mix(in oklab, #2b6fc4 ${Math.round(level * 100)}%, #183062)`
  const low = dark ? 0 : Math.round((1 - 4 * progress * (1 - progress)) * 22)
  const horizon = `color-mix(in oklab, var(--color-produced) ${low}%, ${sky})`
  const background = dark ? 'linear-gradient(#050b1f, #0f1d45)' : `linear-gradient(${sky} 35%, ${horizon})`

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:grid-rows-2" aria-busy={busy || energy.loading}>
        <section
          className={cx(glass, 'relative isolate grid gap-6 overflow-hidden rounded-[2rem] p-5 sm:p-8 lg:row-span-2')}
          style={{ background }}
        >
          {dark && <Stars />}
          <div className="relative">
            <h1 tabIndex={-1} className="grid">
              <span className="text-lg text-[#dbe4f8]">Producing now</span>
              <span
                className={cx(
                  heading,
                  'text-[clamp(3.25rem,2rem+5vw,6.5rem)] leading-[0.95] tracking-[-0.03em] tabular-nums',
                )}
              >
                {power}
              </span>
            </h1>
            <p className="mt-3 text-[#dbe4f8]" aria-live="polite">
              {note}
            </p>
          </div>
          <Arc
            progress={progress}
            level={level}
            rise={sun ? roughTime(sun.rise) : undefined}
            set={sun ? roughTime(sun.set) : undefined}
          />
        </section>

        <section className={readoutClass}>
          <h2>Produced today</h2>
          <p className={figureClass}>{energyToday == null ? 'No data' : kwh(energyToday)}</p>
          {expected != null && (
            <>
              {energyToday != null && <Meter share={energyToday / expected} />}
              <p>A whole day around this date usually gives {kwh(expected)}.</p>
            </>
          )}
        </section>

        <section className={readoutClass}>
          <h2>Capacity of all panels</h2>
          <p className={figureClass}>{capacity ? `${capacity} kW` : 'Unknown'}</p>
          {share != null && (
            <>
              <Meter share={level} />
              <p>{Math.round(share * 100)}% in use now.</p>
            </>
          )}
          {share == null && capacity && <p>The most they can produce at one moment.</p>}
        </section>
      </div>

      <nav className="grid gap-3 md:grid-cols-3" aria-label="Compare">
        <OpenButton
          name="Day by day"
          period="Yesterday"
          value={yesterday == null ? 'no data' : kwh(yesterday)}
          bars={days.slice(-14).map((row) => row.produced ?? 0)}
          onClick={() => onOpen('days')}
        />
        <OpenButton
          name="Months by year"
          period={`${monthName} so far`}
          value={kwh(total(during(month)))}
          bars={MONTH_NAMES.map((_, i) => total(during(`${year}-${String(i + 1).padStart(2, '0')}`)))}
          onClick={() => onOpen('months')}
        />
        <OpenButton
          name="Year by year"
          period={`${year} so far`}
          value={kwh(total(during(year)))}
          bars={years.map((key) => total(during(key)))}
          onClick={() => onOpen('years')}
        />
      </nav>
    </div>
  )
}
