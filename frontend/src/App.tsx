import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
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
import { Button, Icon, Light, Segmented } from './ui'
import { useIndicator } from './hooks'
import { controlClass, cx, heading, linkClass } from './styles'

export type View = 'days' | 'months' | 'years'
type Tab = 'power' | 'hours' | 'panels'

const VIEWS: { key: View; name: string }[] = [
  { key: 'days', name: 'Day by day' },
  { key: 'months', name: 'Months by year' },
  { key: 'years', name: 'Year by year' },
]

/** The pages in the header, with the short names of the bar at the bottom of phones. */
const PAGES: { key: View | 'home'; name: string; short: string }[] = [
  { key: 'home', name: 'Now', short: 'Now' },
  ...VIEWS.map(({ key, name }) => ({ key, name, short: { days: 'Days', months: 'Months', years: 'Years' }[key] })),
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
    // The page fades to the next one where the browser can, with the header staying in place.
    const update = () => {
      const next = read()
      if (!document.startViewTransition) return setView(next)
      document.startViewTransition(() => flushSync(() => setView(next)))
    }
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


const shell = 'mx-auto w-full max-w-[100rem] px-[clamp(0.875rem,2.45vw,2.5rem)]'

/** A plain page for the setup and error messages, before the dashboard can open. */
function Notice({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <main className={cx(shell, 'grid min-h-dvh place-items-center py-12')}>
      <div className="grid w-full max-w-2xl justify-items-start gap-4 motion-safe:animate-enter">
        <Logo className="size-10" />
        {title && <h1 className={cx(heading, 'text-[clamp(1.75rem,1.3rem+1.4vw,2.5rem)] leading-tight text-balance')}>{title}</h1>}
        {children}
      </div>
    </main>
  )
}

function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cx('shrink-0', className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--color-glass)" />
      <path d="M16 4v24M4 16h24" stroke="var(--color-glass-line)" strokeWidth="2" />
      <circle cx="16" cy="16" r="6" fill="var(--color-produced)" />
    </svg>
  )
}

function Setup({ missing }: { missing: string[] }) {
  return (
    <Notice title={`Add ${missing.join(' and ')} to connect your panels`}>
      <p>Open the .env file in the project folder and add:</p>
      <pre className="w-full rounded-2xl border border-line bg-control px-5 py-4 select-all">
        {missing.map((name) => `${name}=your value`).join('\n')}
      </pre>
      {missing.includes('SID') && (
        <p>SID is the ID of your solar system. Look for it on the account information page of the EMA app.</p>
      )}
      <p>If you use Docker, then run “docker compose up -d” to apply the change.</p>
      <Button onClick={() => location.reload()}>Check again</Button>
    </Notice>
  )
}

/** Shapes in the size of the main page, while the system loads. */
function Skeleton() {
  const block = 'rounded-3xl bg-glass motion-safe:animate-pulse-soft'
  return (
    <main className={cx(shell, 'grid gap-4 py-6')} aria-busy="true">
      <p role="status" className="sr-only">
        Loading your system…
      </p>
      <div className="h-10 w-48 rounded-xl bg-line/60 motion-safe:animate-pulse-soft" />
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr] lg:grid-rows-2">
        <div className={cx(block, 'h-[clamp(22rem,52vh,34rem)] rounded-[2rem] lg:row-span-2')} />
        <div className={cx(block, 'h-40 lg:h-auto')} />
        <div className={cx(block, 'h-40 lg:h-auto')} />
      </div>
    </main>
  )
}

interface NavProps {
  view: View | 'home'
  short?: boolean
}

/** Links to the pages, with a thumb that slides to the open one. */
function PageLinks({ view, short }: NavProps) {
  const [ref, box] = useIndicator<HTMLDivElement>(view)
  return (
    <div
      ref={ref}
      className={cx('relative flex', short ? 'grid grid-cols-4 gap-1 p-1.5' : 'rounded-xl border border-line bg-control p-1')}
    >
      {box && (
        <span
          aria-hidden="true"
          className={cx(
            'absolute rounded-lg bg-ink transition-[left,width] duration-300 ease-out-soft',
            short ? 'inset-y-1.5' : 'inset-y-1',
          )}
          style={{ left: box.left, width: box.width }}
        />
      )}
      {PAGES.map(({ key, name, short: shortName }) => (
        <a
          key={key}
          href={`#${key}`}
          data-active={key === view}
          aria-current={key === view ? 'page' : undefined}
          className={cx(
            'relative flex min-h-10 items-center justify-center rounded-lg px-3.5 font-medium whitespace-nowrap transition-colors duration-200',
            short && 'min-h-12 text-[0.9375rem]',
            key === view ? 'text-page' : 'text-ink-2 hover:text-ink',
          )}
        >
          {short ? shortName : name}
        </a>
      ))}
    </div>
  )
}

interface HeaderProps {
  view: View | 'home'
  status: ReactNode
  busy: boolean
  onRefresh: () => void
}

function Header({ view, status, busy, onRefresh }: HeaderProps) {
  return (
    <>
      <header className="site-header sticky top-0 z-30 border-b border-line/70 bg-page/80 backdrop-blur-xl backdrop-saturate-150">
        <div className={cx(shell, 'flex min-h-16 items-center gap-4 py-2')}>
          <a href="#home" className={cx(heading, 'mr-auto flex items-center gap-2.5 rounded-lg text-lg md:mr-2')}>
            <Logo className="size-8" />
            Solar panels
          </a>
          <nav aria-label="Pages" className="max-md:hidden">
            <PageLinks view={view} />
          </nav>
          <p className="ml-auto text-sm text-ink-2 max-lg:hidden">{status}</p>
          <Button onClick={onRefresh} disabled={busy} aria-label={busy ? 'Loading' : 'Refresh'} className="px-3">
            <Icon name="refresh" className={cx('size-[1.125rem]', busy && 'motion-safe:animate-spin')} />
            <span className="max-sm:hidden">{busy ? 'Loading…' : 'Refresh'}</span>
          </Button>
        </div>
      </header>
      <nav
        aria-label="Pages"
        className="tab-bar fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-page/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 md:hidden"
      >
        <PageLinks view={view} short />
      </nav>
    </>
  )
}

const alertClass = 'rounded-2xl border border-critical/35 bg-critical/10 px-4 py-3 font-semibold text-critical'
const titleClass = 'grid gap-1 text-balance'
const titleLabel = 'font-sans text-base font-normal text-ink-2'
const titleText = cx(heading, 'text-[clamp(1.75rem,1.2rem+1.8vw,2.75rem)] leading-[1.1]')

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

  // A new page starts at the top. If the button that opened it is gone, the focus moves to its heading.
  const lastView = useRef(view)
  useLayoutEffect(() => {
    if (lastView.current === view) return
    lastView.current = view
    window.scrollTo({ top: 0, behavior: 'instant' })
    const focused = document.activeElement
    if (!focused || focused === document.body || !focused.isConnected) {
      document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
    }
  }, [view])

  if (!overview.data || !history.data || !today || !day) {
    const error = overview.error ?? history.error
    return error ? (
      <Notice title="Can't load your system">
        <p role="alert">{error}</p>
        <Button onClick={() => setRefresh(refresh + 1)}>Try again</Button>
      </Notice>
    ) : (
      <Skeleton />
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
  const stale = busy || waiting
  const status = (
    <Light tone={lightClass}>
      {lightText}
      {battery && `. Battery at ${battery.soc}%`}
    </Light>
  )

  function select(next: string) {
    const target = next >= today! ? today! : next < first ? first : next
    holdYear(target.slice(0, 4))
    setPicked(target === today ? null : target)
  }

  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <Header view={view} status={status} busy={busy} onRefresh={() => setRefresh(refresh + 1)} />

      <main className={cx(shell, 'grid grid-cols-[minmax(0,1fr)] gap-6 pt-5 pb-8 sm:pt-7')}>
        {demo && (
          <p className="w-fit rounded-full bg-produced/25 px-4 py-1.5 text-sm font-semibold">
            Demo mode: these numbers are made up. Remove DEMO=1 to see your panels.
          </p>
        )}
        <p className="text-ink-2 lg:hidden">{status}</p>
        {updateError && (
          <p role="alert" className={alertClass}>
            Showing saved data, because the update failed. {updateError}
          </p>
        )}

        {isHome ? (
          <Home overview={overview.data} days={days} refresh={refresh} busy={busy} onOpen={setView} />
        ) : (
          <>
            <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
              {view === 'days' && (
                <h1 aria-live="polite" tabIndex={-1} className={titleClass}>
                  <span className={titleLabel}>{day === today ? 'Today' : fullDate(day)}</span>
                  <span className={titleText}>
                    {value == null ? 'No data' : `${kwh(value)} ${verb}${day === today ? ' so far' : ''}`}
                  </span>
                </h1>
              )}
              {view === 'months' && (
                <h1 tabIndex={-1} className={titleClass}>
                  <span className={titleLabel}>Most {verb} in one month</span>
                  <span className={titleText}>
                    {kwh(top.total)} in {top.name}
                  </span>
                </h1>
              )}
              {view === 'years' && (
                <h1 tabIndex={-1} className={titleClass}>
                  <span className={titleLabel}>Since {plainDate(first)}</span>
                  <span className={titleText}>
                    {Math.round(lifetime).toLocaleString('en')} kWh {verb}
                  </span>
                </h1>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 max-lg:order-1 lg:row-span-2">
                {metered && (
                  <Segmented
                    label="Show"
                    options={[
                      { key: 'produced', name: 'Produced' },
                      { key: 'consumed', name: 'Used' },
                    ]}
                    value={chosenMetric}
                    onChange={setMetric}
                  />
                )}
                {view === 'days' && (
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Day">
                    <Button aria-label="Previous day" className="px-3" disabled={day <= first} onClick={() => select(addDays(day, -1))}>
                      <Icon name="left" />
                    </Button>
                    <input
                      type="date"
                      aria-label="Date"
                      className={cx(controlClass, 'tabular-nums')}
                      value={day}
                      min={first}
                      max={today}
                      onChange={(event) => {
                        if (event.target.value) select(event.target.value)
                      }}
                    />
                    <Button aria-label="Next day" className="px-3" disabled={day >= today} onClick={() => select(addDays(day, 1))}>
                      <Icon name="right" />
                    </Button>
                    <Button disabled={day === today} onClick={() => select(today)}>
                      Today
                    </Button>
                  </div>
                )}
              </div>
              <p className="max-w-[70ch] text-ink-2">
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
                    <button className={cx(linkClass, 'text-ink')} onClick={() => select(best.date)}>
                      {plainDate(best.date)}
                    </button>
                    .
                  </>
                )}
              </p>
            </div>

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
              <div className="grid gap-4">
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
                      <div
                        className="grid min-h-96 grid-cols-[minmax(0,1fr)] content-start gap-6 border-t border-glass-line px-4 pt-5 pb-6 sm:px-6 motion-safe:animate-enter"
                        aria-busy={stale}
                      >
                        <Tabs
                          label="Details of this day"
                          tabs={TABS}
                          active={tab}
                          onChange={setTab}
                          // Tall enough for any tab, so switching doesn't move the years below.
                          className={cx('min-h-[23.5rem] transition-opacity duration-300', stale && 'opacity-50')}
                        >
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
                          <div className={cx('transition-opacity duration-300', stale && 'opacity-50')}>
                            <Splits totals={energy.data?.totals ?? {}} battery={system.kind === 'storage'} />
                          </div>
                        )}
                      </div>
                    )}
                  </Year>
                ))}
              </div>
            )}
          </>
        )}

        <footer className="mt-4 grid gap-2 border-t border-line pt-6 text-sm text-ink-2 [&_p]:max-w-[75ch]">
          {view !== 'years' && (
            <p>
              <strong className="font-semibold text-ink">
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
    </div>
  )
}

export default function App() {
  const status = useApi<Status>('/api/status')
  if (status.error) {
    return (
      <Notice title="Can't reach the backend">
        <p role="alert">{status.error}</p>
        <Button onClick={() => location.reload()}>Try again</Button>
      </Notice>
    )
  }
  if (!status.data) return null
  return status.data.missing.length ? (
    <Setup missing={status.data.missing} />
  ) : (
    <Dashboard demo={status.data.demo} />
  )
}
