import { kwh, type Day, type Energy, type Metric, type Result } from './api'
import { addDays, fullDate, MONTH_NAMES } from './dates'
import { EnergyChart } from './EnergyChart'
import { HourChart } from './HourChart'
import { Tabs } from './Tabs'
import { Button, Icon } from './ui'
import { cx, headClass, headSub, headTitle } from './styles'

export type DayTab = 'power' | 'hours'

const TABS: { key: DayTab; name: string }[] = [
  { key: 'power', name: 'Power through the day' },
  { key: 'hours', name: 'Energy by hour' },
]

interface Props {
  day: string
  /** Every day since installation, oldest first. */
  days: Day[]
  metric: Metric
  today: string
  energy: Result<Energy>
  /** The energy is still that of the previous day. */
  waiting: boolean
  tab: DayTab
  onTab: (tab: DayTab) => void
  onChange: (day: string) => void
  onClose: () => void
}

/** The hours and power curve of one day, opened from its month. */
export function DayHours({
  day,
  days,
  metric,
  today,
  energy,
  waiting,
  tab,
  onTab,
  onChange,
  onClose,
}: Props) {
  const total = days.find((row) => row.date === day)?.[metric]
  const busy = waiting || energy.loading

  return (
    <>
      <div className={headClass}>
        <Button autoFocus onClick={onClose} className="bg-transparent">
          <Icon name="left" className="-ml-1 size-4" /> {MONTH_NAMES[Number(day.slice(5, 7)) - 1]} {day.slice(0, 4)}
        </Button>
        <h2 aria-live="polite" className={headTitle}>
          {fullDate(day)}
          <span className={headSub}>{total == null ? 'No data' : `${kwh(total)}${day === today ? ' so far' : ''}`}</span>
        </h2>
        <div className="flex gap-1" role="group" aria-label="Day">
          <Button
            className="bg-transparent px-3"
            aria-label="Previous day"
            disabled={day <= (days[0]?.date ?? today)}
            onClick={() => onChange(addDays(day, -1))}
          >
            <Icon name="left" />
          </Button>
          <Button className="bg-transparent px-3" aria-label="Next day" disabled={day >= today} onClick={() => onChange(addDays(day, 1))}>
            <Icon name="right" />
          </Button>
        </div>
      </div>
      <div className={cx('min-h-[27rem] transition-opacity duration-300', busy && 'opacity-50')} aria-busy={busy}>
        <Tabs label="Details of this day" tabs={TABS} active={tab} onChange={onTab}>
          {energy.error && !busy ? (
            <p role="alert">{energy.error}</p>
          ) : (
            energy.data &&
            (tab === 'power' ? (
              <EnergyChart energy={energy.data} />
            ) : (
              <HourChart energy={energy.data} metric={metric} />
            ))
          )}
        </Tabs>
      </div>
    </>
  )
}
