import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { View } from './App'
import { kwh, useApi, watts, type Day, type Energy, type Overview } from './api'
import { addDays, MONTH_NAMES, usual } from './dates'
import { Moon, Sun } from './Sky'

const DAY_MS = 86_400_000

/** The current time, updated every minute so that the sun sets on a page left open. */
function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

/** Compares the time of day only, because a page left open keeps the sun times of an older day. */
function isDark({ rise, set }: { rise: string; set: string }, now: number) {
  const start = Date.parse(rise)
  const sinceSunrise = (((now - start) % DAY_MS) + DAY_MS) % DAY_MS
  return sinceSunrise > Date.parse(set) - start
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
    <button className="open" onClick={onClick}>
      <span className="preview" aria-hidden="true">
        {bars.map((bar, i) => (
          <i key={i} style={{ height: `${(bar / most) * 100}%` }} />
        ))}
      </span>
      <span>
        <strong>{name}</strong>
        <span className="open-value">
          {period} <b>{value}</b>
        </span>
      </span>
    </button>
  )
}

interface Props {
  overview: Overview
  days: Day[]
  refresh: number
  status: ReactNode
  busy: boolean
  onRefresh: () => void
  onOpen: (view: View) => void
}

export function Home({ overview, days, refresh, status, busy, onRefresh, onOpen }: Props) {
  const { today, sun, system } = overview
  const now = useNow()
  const energy = useApi<Energy>(`/api/energy?period=day&day=${today}`, refresh)
  const loading = busy || energy.loading
  const reading = lastReading(energy.data)
  // Without sun times, the panels themselves tell whether there is light.
  const dark = sun ? isDark(sun, now) : reading?.value === 0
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

  return (
    <div className="home">
      <div className="readouts" aria-busy={loading}>
        <section
          className={dark ? 'glass sky night' : 'glass sky'}
          style={{ '--level': `${Math.round(level * 100)}%` } as CSSProperties}
        >
          {dark ? <Moon /> : <Sun level={level} />}
          <div>
            <h1 tabIndex={-1}>
              <span>Producing now</span> {power}
            </h1>
            <p>{note}</p>
          </div>
        </section>

        <section className="glass readout">
          <h2>Produced today</h2>
          <p className="figure">{energyToday == null ? 'No data' : kwh(energyToday)}</p>
          {expected != null && <p>A whole day around this date usually gives {kwh(expected)}.</p>}
        </section>

        <section className="glass readout">
          <h2>Capacity of all panels</h2>
          <p className="figure">{capacity ? `${capacity} kW` : 'Unknown'}</p>
          {share != null && (
            <>
              <div className="meter" aria-hidden="true">
                <i style={{ width: `${level * 100}%` }} />
              </div>
              <p>{Math.round(share * 100)}% in use now.</p>
            </>
          )}
          {share == null && capacity && <p>The most they can produce at one moment.</p>}
        </section>
      </div>

      <nav className="opens" aria-label="Compare">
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

      <div className="status">
        {status}
        <button className="link" disabled={loading} onClick={onRefresh}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
    </div>
  )
}
