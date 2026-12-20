import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { kwh, useApi, type Day, type Energy, type Overview, type Panel, type Status } from './api'
import { addDays, bestMonth, fullDate, plainDate, samePeriod, usual } from './dates'
import { MonthsByYear, YearByYear } from './Comparisons'
import { EnergyChart } from './EnergyChart'
import { Home } from './Home'
import { HourChart } from './HourChart'
import { Panels } from './Panels'
import { Splits } from './Splits'
import { Tabs } from './Tabs'
import { Year } from './Year'

export type View = 'days' | 'months' | 'years'
type Tab = 'power' | 'hours' | 'panels'

const VIEWS: { key: View; name: string }[] = [
  { key: 'days', name: 'Day by day' },
  { key: 'months', name: 'Months by year' },
  { key: 'years', name: 'Year by year' },
]

const TABS: { key: Tab; name: string }[] = [
  { key: 'power', name: 'Power through the day' },
  { key: 'hours', name: 'Energy by hour' },
  { key: 'panels', name: 'Output of each panel' },
]

const LIGHTS: Record<number, [string, string]> = {
  1: ['good', 'Working normally'],
  2: ['warning', 'Some inverters have alarms'],
  3: ['critical', 'The ECU has a network problem'],
  4: ['unknown', 'No data uploaded yet'],
}

/** Follows `value` once it stops changing, so skimming past days doesn't load each one. */
function useSettled<T>(value: T): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 350)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

/** Keeps the clicked year where it is on screen when the details move between years. */
function useSteadyYear(selectedYear: string | undefined) {
  const before = useRef<number | null>(null)
  const top = (year: string) => document.getElementById(`year-${year}`)?.getBoundingClientRect().top
  useLayoutEffect(() => {
    if (before.current === null || !selectedYear) return
    window.scrollBy({ top: (top(selectedYear) ?? before.current) - before.current, behavior: 'instant' })
    before.current = null
  }, [selectedYear])
  return (year: string) => {
    if (year !== selectedYear) before.current = top(year) ?? null
  }
}

/** The view is in the address, so the browser's back button returns to the main page. */
function useView(): [View | 'home', (view: View | 'home') => void] {
  const read = () => VIEWS.find(({ key }) => location.hash === `#${key}`)?.key ?? 'home'
  const [view, setView] = useState<View | 'home'>(read)
  useEffect(() => {
    const update = () => setView(read())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return [view, (next) => (location.hash = next)]
}

function change(now: number, before: number): string {
  const percent = Math.round((now / before - 1) * 100)
  if (percent === 0) return 'about the same as'
  return `${Math.abs(percent)}% ${percent > 0 ? 'more' : 'less'} than`
}

function groupByYear(days: Day[]): [string, Day[]][] {
  const years = new Map<string, Day[]>()
  for (const row of days) {
    const year = row.date.slice(0, 4)
    years.set(year, [...(years.get(year) ?? []), row])
  }
  return [...years].reverse()
}

function Setup({ missing }: { missing: string[] }) {
  return (
    <main className="setup">
      <h1>Add {missing.join(' and ')} to connect your panels</h1>
      <p>Open the .env file in the project folder and add:</p>
      <pre>{missing.map((name) => `${name}=your value`).join('\n')}</pre>
      {missing.includes('SID') && (
        <p>SID is the ID of your solar system. Look for it on the account information page of the EMA app.</p>
      )}
      <p>If you use Docker, then run “docker compose up -d” to apply the change.</p>
      <button onClick={() => location.reload()}>Check again</button>
    </main>
  )
}

function Dashboard({ demo }: { demo: boolean }) {
  const [picked, setPicked] = useState<string | null>(null)
  const [chosenMetric, setMetric] = useState<'produced' | 'consumed'>('produced')
  const [hovered, setHovered] = useState<string | null>(null)
  const [view, setView] = useView()
  const [tab, setTab] = useState<Tab>('power')
  const [refresh, setRefresh] = useState(0)

  const overview = useApi<Overview>('/api/overview', refresh)
  const history = useApi<Day[]>('/api/days', refresh)
  const today = overview.data?.today
  const day = picked ?? today
  const settled = useSettled(day)
  const isHome = view === 'home'
  const metric = isHome ? 'produced' : chosenMetric
  // Also loaded on the main page: refreshing there then covers this, without a request of its own later.
  const energy = useApi<Energy>(settled ? `/api/energy?period=day&day=${settled}` : null, refresh)
  const panels = useApi<Panel[]>(
    settled && !isHome && tab === 'panels' ? `/api/panels?day=${settled}` : null,
    refresh,
  )
  const years = useMemo(() => groupByYear(history.data ?? []), [history.data])
  const holdYear = useSteadyYear(day?.slice(0, 4))

  // The button that changed the page is gone, so the focus moves to the new page's heading.
  const wasHome = useRef(isHome)
  useEffect(() => {
    if (wasHome.current === isHome) return
    wasHome.current = isHome
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }, [isHome])

  if (!overview.data || !history.data || !today || !day) {
    const error = overview.error ?? history.error
    return (
      <main className="setup">
        {error ? (
          <>
            <h1>Can't load your system</h1>
            <p role="alert">{error}</p>
            <button onClick={() => setRefresh(refresh + 1)}>Try again</button>
          </>
        ) : (
          <p role="status">Loading your system…</p>
        )}
      </main>
    )
  }

  const { system, battery, updated, warning, calls_this_month } = overview.data
  const days = history.data
  const [lightClass, lightText] = LIGHTS[system.light ?? 4] ?? LIGHTS[4]
  const first = days[0]?.date ?? today
  const value = days.find((row) => row.date === day)?.[metric]
  const expected = usual(days, metric, day)
  const best = days.reduce<Day | null>(
    (top, row) => ((row[metric] ?? 0) > (top?.[metric] ?? 0) ? row : top),
    null,
  )
  const lifetime = days.reduce((sum, row) => sum + (row[metric] ?? 0), 0)
  const metered = days.some((row) => row.consumed != null)
  const verb = metric === 'produced' ? 'produced' : 'used'
  const busy = overview.loading || history.loading || energy.loading || panels.loading
  const waiting = settled !== day
  const top = bestMonth(years, metric)
  const period = samePeriod(years, metric, today)
  const updateError = warning ?? overview.error ?? history.error

  function select(next: string) {
    const target = next >= today! ? today! : next < first ? first : next
    holdYear(target.slice(0, 4))
    setPicked(target === today ? null : target)
  }

  return (
    <main>
      {demo && (
        <p className="demo">Demo mode: these numbers are made up. Remove DEMO=1 to see your panels.</p>
      )}

      {isHome ? (
        <>
          {updateError && (
            <p role="alert" className="alert">
              Showing saved data, because the update failed. {updateError}
            </p>
          )}
          <Home
            overview={overview.data}
            days={days}
            refresh={refresh}
            status={
              <p className={`light ${lightClass}`}>
                {lightText}
                {battery && `. Battery at ${battery.soc}%`}
              </p>
            }
            busy={busy}
            onRefresh={() => setRefresh(refresh + 1)}
            onOpen={setView}
          />
        </>
      ) : (
        <>
          <button className="link home-link" onClick={() => setView('home')}>
            ‹ Main page
          </button>
          <Tabs label="Compare" tabs={VIEWS} active={view} onChange={setView}>
            <div className="top">
              {view === 'days' && (
                <h1 aria-live="polite" tabIndex={-1}>
                  <span>{day === today ? 'Today' : fullDate(day)}</span>{' '}
                  {value == null ? 'No data' : `${kwh(value)} ${verb}${day === today ? ' so far' : ''}`}
                </h1>
              )}
              {view === 'months' && (
                <h1 tabIndex={-1}>
                  <span>Most {verb} in one month</span> {kwh(top.total)} in {top.name}
                </h1>
              )}
              {view === 'years' && (
                <h1 tabIndex={-1}>
                  <span>Since {plainDate(first)}</span> {Math.round(lifetime).toLocaleString('en')} kWh {verb}
                </h1>
              )}
              <div className="tools">
                {metered && (
                  <div className="group" role="group" aria-label="Show">
                    <button aria-pressed={metric === 'produced'} onClick={() => setMetric('produced')}>
                      Produced
                    </button>
                    <button aria-pressed={metric === 'consumed'} onClick={() => setMetric('consumed')}>
                      Used
                    </button>
                  </div>
                )}
                {view === 'days' && (
                  <div className="group" role="group" aria-label="Day">
                    <button
                      aria-label="Previous day"
                      disabled={day <= first}
                      onClick={() => select(addDays(day, -1))}
                    >
                      ‹
                    </button>
                    <input
                      type="date"
                      aria-label="Date"
                      value={day}
                      min={first}
                      max={today}
                      onChange={(event) => {
                        if (event.target.value) select(event.target.value)
                      }}
                    />
                    <button aria-label="Next day" disabled={day >= today} onClick={() => select(addDays(day, 1))}>
                      ›
                    </button>
                    <button disabled={day === today} onClick={() => select(today)}>
                      Today
                    </button>
                  </div>
                )}
              </div>
              <p className="context">
                {view !== 'days' && period && (
                <>
                    {period.year} so far: {kwh(period.now)}, {change(period.now, period.before)} the same period
                    in {period.previous}.
                </>
                )}
                {view === 'days' && expected != null && <>Usually {kwh(expected)} around this date. </>}
                {view === 'days' && best?.[metric] != null && best.date !== day && (
                <>
                    The most in one day was {kwh(best[metric])}, on{' '}
                    <button className="link" onClick={() => select(best.date)}>
                      {plainDate(best.date)}
                    </button>
                    .
                </>
                )}
              </p>
              <div className="status">
                <p className={`light ${lightClass}`}>
                  {lightText}
                  {battery && `. Battery at ${battery.soc}%`}
                </p>
                <button className="link" disabled={busy} onClick={() => setRefresh(refresh + 1)}>
                  {busy ? 'Loading…' : 'Refresh'}
                </button>
              </div>
            </div>

            {updateError && (
              <p role="alert" className="alert">
                Showing saved data, because the update failed. {updateError}
              </p>
            )}

            {view === 'months' && (
              <MonthsByYear
                years={years}
                metric={metric}
                today={today}
                day={day}
                energy={energy}
                waiting={waiting}
                onSelectDay={select}
              />
            )}
            {view === 'years' && <YearByYear years={years} metric={metric} today={today} />}
            {view === 'days' && (
              <div className="years">
                {years.map(([year, rows]) => (
                  <Year
                    key={year}
                    year={year}
                    days={rows}
                    metric={metric}
                    best={best?.[metric] || 1}
                    selected={day}
                    hovered={hovered}
                    onHover={setHovered}
                    onSelect={select}
                  >
                    {day.startsWith(year) && (
                      <div className={busy || waiting ? 'details stale' : 'details'} aria-busy={busy || waiting}>
                        <Tabs label="Details of this day" tabs={TABS} active={tab} onChange={setTab}>
                          {tab === 'power' && (
                          <>
                              {energy.error && <p role="alert">{energy.error}</p>}
                              {energy.data && <EnergyChart energy={energy.data} />}
                          </>
                          )}
                          {tab === 'hours' && (
                          <>
                              {energy.error && <p role="alert">{energy.error}</p>}
                              {energy.data && <HourChart energy={energy.data} metric={metric} />}
                          </>
                          )}
                          {tab === 'panels' && (
                          <>
                              {panels.error && <p role="alert">{panels.error}</p>}
                              {panels.data && <Panels panels={panels.data} />}
                          </>
                          )}
                        </Tabs>
                        {system.kind !== 'ecu' && (
                          <Splits totals={energy.data?.totals ?? {}} battery={system.kind === 'storage'} />
                        )}
                      </div>
                    )}
                  </Year>
                ))}
              </div>
            )}
          </Tabs>
        </>
      )}

      <footer>
        {view !== 'years' && (
          <p>
            <strong>
              {Math.round(lifetime).toLocaleString('en')} kWh {verb} since {plainDate(first)}
            </strong>
            {system.capacity_kw && ` by a ${system.capacity_kw} kW system`}.{' '}
            {view === 'days' &&
              'Month totals are in kWh. Pale blocks are days when your system sent no data.'}
          </p>
        )}
        {!metered && !isHome && (
          <p>Your home's consumption isn't here, because the system has no meter to measure it.</p>
        )}
        <p>
          {updated &&
            `Updated ${new Date(updated * 1000).toLocaleString('en-GB', {
              day: 'numeric',
              month: 'long',
              hour: '2-digit',
              minute: '2-digit',
            })}. `}
          Your database updates every 4 hours during the day. {calls_this_month.toLocaleString('en')} requests
          to APsystems this month.
        </p>
      </footer>
    </main>
  )
}

export default function App() {
  const status = useApi<Status>('/api/status')
  if (status.error) {
    return (
      <main className="setup">
        <h1>Can't reach the backend</h1>
        <p role="alert">{status.error}</p>
        <button onClick={() => location.reload()}>Try again</button>
      </main>
    )
  }
  if (!status.data) return null
  return status.data.missing.length ? (
    <Setup missing={status.data.missing} />
  ) : (
    <Dashboard demo={status.data.demo} />
  )
}
