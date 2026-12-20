import { kwh, type Day, type Energy, type Metric, type Result } from './api'
import { addDays, fullDate, MONTH_NAMES } from './dates'
import { HourChart } from './HourChart'

interface Props {
  day: string
  /** Every day since installation, oldest first. */
  days: Day[]
  metric: Metric
  today: string
  energy: Result<Energy>
  /** The energy is still that of the previous day. */
  waiting: boolean
  onChange: (day: string) => void
  onClose: () => void
}

/** The hours of one day, opened from its month. */
export function DayHours({ day, days, metric, today, energy, waiting, onChange, onClose }: Props) {
  const total = days.find((row) => row.date === day)?.[metric]
  const busy = waiting || energy.loading

  return (
    <>
      <div className="month-head">
        <button autoFocus onClick={onClose}>
          ‹ {MONTH_NAMES[Number(day.slice(5, 7)) - 1]} {day.slice(0, 4)}
        </button>
        <h2 aria-live="polite">
          {fullDate(day)}
          <span>{total == null ? 'No data' : `${kwh(total)}${day === today ? ' so far' : ''}`}</span>
        </h2>
        <div className="group" role="group" aria-label="Day">
          <button
            aria-label="Previous day"
            disabled={day <= (days[0]?.date ?? today)}
            onClick={() => onChange(addDays(day, -1))}
          >
            ‹
          </button>
          <button aria-label="Next day" disabled={day >= today} onClick={() => onChange(addDays(day, 1))}>
            ›
          </button>
        </div>
      </div>
      <div className={busy ? 'hours stale' : 'hours'} aria-busy={busy}>
        {energy.error && !busy ? (
          <p role="alert">{energy.error}</p>
        ) : (
          energy.data && <HourChart energy={energy.data} metric={metric} />
        )}
      </div>
    </>
  )
}
