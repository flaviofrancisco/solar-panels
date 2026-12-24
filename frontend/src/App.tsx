import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { kwh, useApi, type Day, type Energy, type Overview, type Panel, type Status, type SunDay } from './api'
import { addDays, bestMonth, fullDate, plainDate, samePeriod, usual } from './dates'
import { MonthsByYear, YearByYear } from './Comparisons'
import { EnergyChart } from './EnergyChart'
import { HomeSheet, HomeSky } from './Home'
import { HourChart } from './HourChart'
import { Panels } from './Panels'
import { Splits } from './Splits'
import { defaultSunYear, duration, yearSummary } from './sun'
import { SunHours } from './SunHours'
import { Tabs } from './Tabs'
import { Year } from './Year'
import { Button, Icon, Light, Segmented } from './ui'
import { useIndicator } from './hooks'
import { Stars } from './Sky'
import { lastReading, PLAIN_SKY, skyAt, useNow, type Sky } from './skyColors'
import { controlClass, cx, heading, shell, skyButton } from './styles'

export type View = 'days' | 'months' | 'years' | 'sun'
type Tab = 'power' | 'hours' | 'panels'

const VIEWS: { key: View; name: string }[] = [
  { key: 'days', name: 'Day by day' },
  { key: 'months', name: 'Months by year' },
  { key: 'years', name: 'Year by year' },
  { key: 'sun', name: 'Sun hours' },
]

/** The pages in the header, with the short names of the bar at the bottom of phones. */
const PAGES: { key: View | 'home'; name: string; short: string }[] = [
  { key: 'home', name: 'Now', short: 'Now' },
  ...VIEWS.map(({ key, name }) => ({ key, name, short: { days: 'Days', months: 'Months', years: 'Years', sun: 'Sun' }[key] })),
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
  const shown = useRef(view)
  useEffect(() => {
    shown.current = view
  }, [view])
  useEffect(() => {
    // The page fades to the next one where the browser can, with the header staying in place.
    const update = () => {
      const next = read()
      if (!document.startViewTransition) return setView(next)
      // The paper slides in from the side of the page that opens, in the order of the tabs.
      const order = (key: View | 'home') => PAGES.findIndex((page) => page.key === key)
      document.documentElement.style.setProperty('--dir', order(next) < order(shown.current) ? '-1' : '1')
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


/** The colours of the sky as properties for the page, so that every part of it can use them. */
function skyStyle(sky: Sky) {
  return {
    '--sky-top': sky.top,
    '--sky-bottom': sky.bottom,
    '--sky-ink': sky.ink,
    '--sky-ink-2': sky.ink2,
  } as CSSProperties
}

/** The browser's own bar on phones takes the colour of the sky. */
function useThemeColor(color: string) {
  useEffect(() => {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'theme-color'
      document.head.append(meta)
    }
    meta.content = color
  }, [color])
}

/** A plain page for the setup and error messages, before the dashboard can open. */
function Notice({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <main className={cx(shell, 'grid min-h-dvh place-items-center py-12')}>
      <div className="grid w-full max-w-2xl justify-items-start gap-4 motion-safe:animate-enter">
        <Logo className="size-10" />
        {title && <h1 className={cx(heading, 'text-[2.25rem] leading-tight text-balance')}>{title}</h1>}
        {children}
      </div>
    </main>
  )
}

function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cx('shrink-0', className)} aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="#ffd23f" opacity="0.3" />
      <circle cx="16" cy="16" r="9.5" fill="#ffd23f" />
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
  const block = 'rounded-full bg-sky-ink/15 motion-safe:animate-pulse-soft'
  return (
    <div className="sky min-h-dvh" style={skyStyle(PLAIN_SKY)} aria-busy="true">
      <p role="status" className="sr-only">
        Loading your system…
      </p>
      <div className="sky-band">
        <div className={cx(shell, 'grid gap-6 pt-6 pb-20')}>
          <div className={cx(block, 'h-8 w-40')} />
          <div className="h-[clamp(8rem,20vh,15rem)]" />
          <div className={cx(block, 'h-5 w-36')} />
          <div className={cx(block, 'h-18 w-64 rounded-3xl')} />
          <div className={cx(block, 'h-6 w-72')} />
        </div>
      </div>
      <div className="relative -mt-7 min-h-60 rounded-t-[1.75rem] bg-page" />
    </div>
  )
}

interface NavProps {
  view: View | 'home'
}

/** Links to the pages on the sky, with a thumb that slides to the open one. */
function SkyLinks({ view }: NavProps) {
  const [ref, box] = useIndicator<HTMLDivElement>(view)
  return (
    <div ref={ref} className="relative flex rounded-full bg-sky-ink/10 p-1">
      {box && (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 rounded-full bg-sky-ink transition-[left,width] duration-300 ease-out-expo"
          style={{ left: box.left, width: box.width }}
        />
      )}
      {PAGES.map(({ key, name }) => (
        <a
          key={key}
          href={`#${key}`}
          data-active={key === view}
          aria-current={key === view ? 'page' : undefined}
          className={cx(
            'relative flex min-h-10 items-center justify-center rounded-full px-4 font-semibold whitespace-nowrap transition-colors duration-200',
            key === view ? 'text-sky' : 'text-sky-ink-2 hover:text-sky-ink',
          )}
        >
          {name}
        </a>
      ))}
    </div>
  )
}

/** The tab bar at the bottom of phones, with a small sun over the open page. */
function TabBar({ view }: NavProps) {
  const [ref, box] = useIndicator<HTMLDivElement>(view)
  return (
    <nav
      aria-label="Pages"
      className="tab-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-page pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div ref={ref} className="relative grid grid-cols-5">
        {box && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 size-1.5 -translate-x-1/2 rounded-full bg-produced transition-[left] duration-300 ease-out-expo"
            style={{ left: box.left + box.width / 2 }}
          />
        )}
        {PAGES.map(({ key, short }) => (
          <a
            key={key}
            href={`#${key}`}
            data-active={key === view}
            aria-current={key === view ? 'page' : undefined}
            className={cx(
              'flex min-h-15 items-center justify-center text-[0.9375rem] transition-colors duration-200',
              key === view ? 'font-bold text-ink' : 'font-medium text-ink-2',
            )}
          >
            {short}
          </a>
        ))}
      </div>
    </nav>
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
    <header className="sky site-header sticky top-0 z-30 bg-sky">
      <div className={cx(shell, 'flex min-h-16 items-center gap-4 py-2')}>
        <a href="#home" className="mr-auto flex items-center gap-2.5 rounded-lg text-lg font-bold tracking-[-0.01em] lg:mr-2">
          <Logo className="size-7" />
          Solar panels
        </a>
        <nav aria-label="Pages" className="max-lg:hidden">
          <SkyLinks view={view} />
        </nav>
        <p className="ml-auto text-sm font-medium max-xl:hidden">{status}</p>
        <button onClick={onRefresh} disabled={busy} aria-label={busy ? 'Loading' : 'Refresh'} className={cx(skyButton, 'px-3.5')}>
          <Icon name="refresh" className={cx('size-[1.125rem]', busy && 'motion-safe:animate-spin')} />
          <span className="max-sm:hidden">{busy ? 'Loading…' : 'Refresh'}</span>
        </button>
      </div>
    </header>
  )
}

const alertClass = 'rounded-2xl border border-critical/35 bg-critical/10 px-4 py-3 font-semibold text-critical'
const titleLabel = 'text-base font-semibold text-sky-ink-2'
const titleText = 'text-[3rem] leading-none font-extrabold tracking-[-0.04em] tabular-nums sm:text-[4rem]'
const titleRest = 'mt-2 text-xl font-semibold tracking-[-0.01em] text-sky-ink'
const skyLink =
  'rounded-sm font-semibold underline decoration-sky-ink/40 underline-offset-[0.2em] transition-colors hover:decoration-current'

function Dashboard({ demo }: { demo: boolean }) {
  const [picked, setPicked] = useState<string | null>(null)
  const [chosenMetric, setMetric] = useState<'produced' | 'consumed'>('produced')
  const [hovered, setHovered] = useState<string | null>(null)
  const [view, setView] = useView()
  const [tab, setTab] = useState<Tab>('power')
  const [chosenSunYear, setSunYear] = useState<string | null>(null)
  const [refresh, setRefresh] = useState(0)
  const now = useNow()

  const overview = useApi<Overview>('/api/overview', refresh)
  const history = useApi<Day[]>('/api/days', refresh)
  const today = overview.data?.today
  const day = picked ?? today
  const settled = useSettled(day)
  const isHome = view === 'home'
  const metric = isHome ? 'produced' : chosenMetric
  // Today's energy gives the sky its reading and is the selected day's energy most of the time,
  // so one request serves both. Away from today, it keeps its last answer instead of loading again.
  const todayEnergy = useApi<Energy>(
    today && (isHome || settled === today) ? `/api/energy?period=day&day=${today}` : null,
    refresh,
  )
  const dayEnergy = useApi<Energy>(
    settled && !isHome && settled !== today ? `/api/energy?period=day&day=${settled}` : null,
    refresh,
  )
  const energy = settled === today ? todayEnergy : dayEnergy
  const panels = useApi<Panel[]>(
    settled && !isHome && tab === 'panels' ? `/api/panels?day=${settled}` : null,
    refresh,
  )
  // Saved data only, so this page costs no requests.
  const sunDays = useApi<SunDay[]>(view === 'sun' ? '/api/sun-hours' : null, refresh)
  const years = useMemo(() => groupByYear(history.data ?? []), [history.data])
  const holdYear = useSteadyYear(day?.slice(0, 4))

  const reading = lastReading(todayEnergy.data)
  const capacity = overview.data?.system.capacity_kw
  const sky = skyAt(
    overview.data?.sun ?? null,
    now,
    reading && capacity ? reading.value / (capacity * 1000) : null,
  )
  useThemeColor(sky.top)
  // The sky fades between colours only once its first reading is in, so the page never opens on
  // the wrong sky and fades through unreadable text.
  const [fades, setFades] = useState(false)
  const settledSky = todayEnergy.data !== undefined || todayEnergy.error !== undefined
  useEffect(() => {
    if (!settledSky || fades) return
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setFades(true)))
    return () => cancelAnimationFrame(frame)
  }, [settledSky, fades])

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
  const busy = overview.loading || history.loading || energy.loading || panels.loading || sunDays.loading
  const sunYear = chosenSunYear ?? defaultSunYear(sunDays.data ?? [], today)
  const sun = yearSummary(sunDays.data ?? [], sunYear)
  const waiting = settled !== day
  const top = bestMonth(years, metric)
  const period = samePeriod(years, metric, today)
  const updateError = warning ?? overview.error ?? history.error
  const stale = busy || waiting
  const night = sky.progress === null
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
    <div
      className={cx(fades && 'sky-root', 'min-h-dvh pb-[calc(3.75rem+env(safe-area-inset-bottom))] lg:pb-0')}
      style={skyStyle(sky)}
    >
      <Header view={view} status={status} busy={busy} onRefresh={() => setRefresh(refresh + 1)} />

      <main>
        <div className="sky sky-band relative isolate">
          {night && <Stars className="-z-10" />}
          <div className={cx(shell, 'grid gap-4 pt-3 pb-16 sm:pt-6', !isHome && 'sm:pb-20')}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium">
              <p className="xl:hidden">{status}</p>
              {demo && (
                <p className="rounded-full bg-sky-ink/12 px-3 py-1 font-semibold">
                  Demo mode: these numbers are made up. Remove DEMO=1 to see your panels.
                </p>
              )}
            </div>

            {isHome && (
              <HomeSky overview={overview.data} days={days} energy={todayEnergy} sky={sky} now={now} />
            )}
            {view === 'days' && (
              <div className="grid gap-3">
                <h1 aria-live="polite" tabIndex={-1} className="grid gap-1">
                  <span className={titleLabel}>{day === today ? 'Today' : fullDate(day)}</span>
                  <span className={titleText}>{value == null ? 'No data' : kwh(value)}</span>
                  {value != null && (
                    <span className={titleRest}>
                      {verb}
                      {day === today ? ' so far' : ''}
                    </span>
                  )}
                </h1>
                <p className="max-w-[60ch] text-sky-ink-2">
                  {expected != null && <>Usually {kwh(expected)} around this date. </>}
                  {best?.[metric] != null && best.date !== day && (
                    <>
                      The most in one day was {kwh(best[metric])}, on{' '}
                      <button className={cx(skyLink, 'text-sky-ink')} onClick={() => select(best.date)}>
                        {plainDate(best.date)}
                      </button>
                      .
                    </>
                  )}
                </p>
              </div>
            )}
            {view === 'months' && (
              <div className="grid gap-3">
                <h1 tabIndex={-1} className="grid gap-1">
                  <span className={titleLabel}>Most {verb} in one month</span>
                  <span className={titleText}>{kwh(top.total)}</span>
                  <span className={titleRest}>in {top.name}</span>
                </h1>
                {period && (
                  <p className="max-w-[60ch] text-sky-ink-2">
                    {period.year} so far: {kwh(period.now)}, {change(period.now, period.before)} the same period
                    in {period.previous}.
                  </p>
                )}
              </div>
            )}
            {view === 'sun' && (
              <div className="grid gap-3">
                <h1 tabIndex={-1} className="grid gap-1">
                  <span className={titleLabel}>Sun hours in {sunYear}</span>
                  <span className={titleText}>
                    {sunDays.data ? `${Math.round(sun.total).toLocaleString('en')} h` : '…'}
                  </span>
                  {sunDays.data && (
                    <span className={titleRest}>
                      of output over {sun.count.toLocaleString('en')} {sun.count === 1 ? 'day' : 'days'}
                    </span>
                  )}
                </h1>
                {sun.longest?.hours && sun.shortest?.hours && (
                  <p className="max-w-[60ch] text-sky-ink-2">
                    Longest {duration(sun.longest.hours)}, on {plainDate(sun.longest.date)}. Shortest{' '}
                    {duration(sun.shortest.hours)}, on {plainDate(sun.shortest.date)}.
                  </p>
                )}
              </div>
            )}
            {view === 'years' && (
              <div className="grid gap-3">
                <h1 tabIndex={-1} className="grid gap-1">
                  <span className={titleLabel}>Since {plainDate(first)}</span>
                  <span className={titleText}>{Math.round(lifetime).toLocaleString('en')} kWh</span>
                  <span className={titleRest}>{verb}</span>
                </h1>
                {period && (
                  <p className="max-w-[60ch] text-sky-ink-2">
                    {period.year} so far: {kwh(period.now)}, {change(period.now, period.before)} the same period
                    in {period.previous}.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="relative -mt-7 rounded-t-[1.75rem] bg-page">
          <div className={cx(shell, 'grid grid-cols-[minmax(0,1fr)] gap-8 pt-7 pb-10 sm:pt-9')}>
            {updateError && (
              <p role="alert" className={alertClass}>
                Showing saved data, because the update failed. {updateError}
              </p>
            )}

            {isHome ? (
              <HomeSheet overview={overview.data} days={days} energy={todayEnergy} sky={sky} onOpen={setView} />
            ) : (
              <>
                {view !== 'sun' && (metered || view === 'days') && (
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                    {view === 'days' && (
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Day">
                        <Button aria-label="Previous day" className="w-11 px-0" disabled={day <= first} onClick={() => select(addDays(day, -1))}>
                          <Icon name="left" />
                        </Button>
                        <input
                          type="date"
                          aria-label="Date"
                          className={cx(controlClass, 'px-3.5 tabular-nums')}
                          value={day}
                          min={first}
                          max={today}
                          onChange={(event) => {
                            if (event.target.value) select(event.target.value)
                          }}
                        />
                        <Button aria-label="Next day" className="w-11 px-0" disabled={day >= today} onClick={() => select(addDays(day, 1))}>
                          <Icon name="right" />
                        </Button>
                        <Button disabled={day === today} onClick={() => select(today)}>
                          Today
                        </Button>
                      </div>
                    )}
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
                  </div>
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
                {view === 'sun' &&
                  (sunDays.data ? (
                    sunDays.data.length ? (
                      <SunHours
                        days={sunDays.data}
                        year={sunYear}
                        today={today}
                        onYear={setSunYear}
                        onOpenDay={(next) => {
                          select(next)
                          setView('days')
                        }}
                      />
                    ) : (
                      <p className="max-w-[62ch] text-ink-2">
                        No days are saved yet. The background sync saves the power of each past day, newest
                        first, and they appear here as it does.
                      </p>
                    )
                  ) : sunDays.error ? (
                    <p role="alert" className={alertClass}>
                      {sunDays.error}
                    </p>
                  ) : (
                    <p role="status" className="text-ink-2 motion-safe:animate-pulse-soft">
                      Reading the saved days…
                    </p>
                  ))}
                {view === 'days' && (
                  <div className="grid gap-8">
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
                            className="grid min-h-96 grid-cols-[minmax(0,1fr)] content-start gap-8 pt-6 motion-safe:animate-enter"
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

            <footer className="mt-6 grid gap-2 border-t border-line pt-6 text-sm text-ink-2 [&_p]:max-w-[75ch]">
              {view !== 'years' && (
                <p>
                  <strong className="font-semibold text-ink">
                    {Math.round(lifetime).toLocaleString('en')} kWh {verb} since {plainDate(first)}
                  </strong>
                  {system.capacity_kw && ` by a ${system.capacity_kw} kW system`}.{' '}
                  {view === 'days' && 'Month totals are in kWh. Pale lines are days when your system sent no data.'}
                </p>
              )}
              {!metered && !isHome && view !== 'sun' && (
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
          </div>
        </div>
      </main>
      <TabBar view={view} />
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
