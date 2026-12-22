import type { ReactNode } from 'react'
import type { View } from './App'
import { kwh, watts, type Day, type Energy, type Overview, type Result } from './api'
import { addDays, MONTH_NAMES, usual } from './dates'
import { Arc } from './Sky'
import { lastReading, roughTime, type Sky } from './skyColors'
import { Icon } from './ui'
import { useRisen } from './hooks'
import { cx, heading, sectionTitle } from './styles'

const total = (days: Day[]) => days.reduce((sum, row) => sum + (row.produced ?? 0), 0)

interface SkyProps {
  overview: Overview
  days: Day[]
  energy: Result<Energy>
  sky: Sky
  now: number
}

/** The power right now, on the sky, under the sun on its arc. */
export function HomeSky({ overview, days, energy, sky, now }: SkyProps) {
  const { today, sun, system } = overview
  const reading = lastReading(energy.data)
  const dark = sky.progress === null
  const capacity = system.capacity_kw
  const level = !dark && reading && capacity ? Math.min(1, reading.value / (capacity * 1000)) : 0
  const energyToday = days.find((row) => row.date === today)?.produced

  let power = '…'
  let note = 'Loading the last reading…'
  if (dark) {
    power = '0 W'
    note = reading ? `Last reading at ${reading.time}.` : ''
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

  const made = energyToday == null ? null : `${kwh(energyToday)} made today${dark ? '' : ' so far'}.`
  const sunNote = sun
    ? dark
      ? `The sun is back around ${roughTime(sun.rise)}.`
      : `The sun sets around ${roughTime(sun.set)}.`
    : dark
      ? "It's dark at your panels."
      : ''
  const [kw, unit] = power.includes(' ') ? power.split(' ') : [power, '']

  return (
    <div className="grid gap-5 pb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-end lg:gap-12 lg:pb-20">
      <div className="lg:order-2">
        <Arc
          progress={sky.progress}
          level={level}
          now={now}
          rise={sun ? roughTime(sun.rise) : undefined}
          set={sun ? roughTime(sun.set) : undefined}
        />
      </div>
      <div className="grid gap-3" aria-busy={energy.loading}>
        <h1 tabIndex={-1} className="grid">
          <span className="text-base font-semibold text-sky-ink-2">{dark ? 'Power at night' : 'Power right now'}</span>
          <span className="text-[4.5rem] leading-none font-extrabold tracking-[-0.045em] tabular-nums sm:text-[6rem]">
            {kw}
            {unit && <span className="ml-2 text-[2rem] tracking-[-0.02em] sm:text-[2.5rem]">{unit}</span>}
          </span>
        </h1>
        <p className="max-w-[30ch] text-xl leading-snug text-balance" aria-live="polite">
          {made} {sunNote}
        </p>
        {note && <p className="text-sm text-sky-ink-2">{note}</p>}
      </div>
    </div>
  )
}

/** A thin bar that fills to `share` (0 to 1) once the page has opened. */
function Meter({ share, label }: { share: number; label: string }) {
  const risen = useRisen()
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-well" role="img" aria-label={label}>
      <i
        className="block h-full rounded-full bg-produced transition-[width] duration-[1.4s] ease-out-expo"
        style={{ width: `${risen ? Math.min(1, share) * 100 : 0}%` }}
      />
    </div>
  )
}

function Fact({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <div className="grid content-start gap-2 border-line not-first:border-t not-first:pt-5 sm:not-first:border-t-0 sm:not-first:pt-0 lg:not-first:border-t lg:not-first:pt-5">
      <h2 className="text-ink-2">{label}</h2>
      <p className={cx(heading, 'text-[1.75rem] leading-none tabular-nums')}>{value}</p>
      {children}
    </div>
  )
}

interface LinkProps {
  name: string
  period: string
  value: string
  onClick: () => void
}

function ViewLink({ name, period, value, onClick }: LinkProps) {
  return (
    <li>
      <button
        className={cx(
          'group grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 border-t border-line py-4 text-left',
          'transition-colors duration-200 hover:text-ink',
        )}
        onClick={onClick}
      >
        <span className="text-lg font-semibold">{name}</span>
        <span className="text-right text-ink-2 max-sm:text-[0.9375rem]">
          {period} <b className="font-semibold whitespace-nowrap text-ink tabular-nums">{value}</b>
        </span>
        <Icon
          name="right"
          className="text-ink-2 transition-transform duration-200 ease-out-soft group-hover:translate-x-1 group-hover:text-ink"
        />
      </button>
    </li>
  )
}

interface SheetProps {
  overview: Overview
  days: Day[]
  energy: Result<Energy>
  sky: Sky
  onOpen: (view: View) => void
}

/** Today against a usual day, the capacity in use, and the ways into the history. */
export function HomeSheet({ overview, days, energy, sky, onOpen }: SheetProps) {
  const { today, system } = overview
  const reading = lastReading(energy.data)
  const capacity = system.capacity_kw
  const share = sky.progress !== null && reading && capacity ? reading.value / (capacity * 1000) : null

  const year = today.slice(0, 4)
  const month = today.slice(0, 7)
  const monthName = MONTH_NAMES[Number(today.slice(5, 7)) - 1]
  const produced = (date: string) => days.find((row) => row.date === date)?.produced
  const energyToday = produced(today)
  const yesterday = produced(addDays(today, -1))
  const expected = usual(days, 'produced', today)
  const during = (period: string) => days.filter((row) => row.date.startsWith(period))

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-12">
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
        <Fact label="Produced today" value={energyToday == null ? 'No data' : kwh(energyToday)}>
          {expected != null && (
            <>
              {energyToday != null && (
                <Meter share={energyToday / expected} label={`${Math.round((energyToday / expected) * 100)}% of a usual day`} />
              )}
              <p className="text-ink-2">A whole day around this date usually gives {kwh(expected)}.</p>
            </>
          )}
        </Fact>
        <Fact label="Capacity of all panels" value={capacity ? `${capacity} kW` : 'Unknown'}>
          {share != null ? (
            <>
              <Meter share={share} label={`${Math.round(share * 100)}% in use`} />
              <p className="text-ink-2">{Math.round(share * 100)}% in use now.</p>
            </>
          ) : (
            capacity && <p className="text-ink-2">The most they can produce at one moment.</p>
          )}
        </Fact>
      </div>

      <nav aria-labelledby="look-back">
        <h2 id="look-back" className={cx(sectionTitle, 'mb-2')}>
          Look back
        </h2>
        <ul className="border-b border-line">
          <ViewLink
            name="Day by day"
            period="Yesterday"
            value={yesterday == null ? 'no data' : kwh(yesterday)}
            onClick={() => onOpen('days')}
          />
          <ViewLink
            name="Months by year"
            period={`${monthName} so far`}
            value={kwh(total(during(month)))}
            onClick={() => onOpen('months')}
          />
          <ViewLink
            name="Year by year"
            period={`${year} so far`}
            value={kwh(total(during(year)))}
            onClick={() => onOpen('years')}
          />
        </ul>
      </nav>
    </div>
  )
}
