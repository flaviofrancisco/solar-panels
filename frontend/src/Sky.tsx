import { useId, type CSSProperties } from 'react'
import { useRisen } from './hooks'
import { moonPhase } from './skyColors'
import { cx } from './styles'

/** A pale sun with soft rings of light that grow with `level`, from 0 (no output) to 1 (full output). */
export function Sun({ level, className }: { level: number; className?: string }) {
  return (
    <svg className={className} viewBox="-100 -100 200 200" aria-hidden="true">
      <g className="halo" fill="#fff6cf">
        <circle r={46 + 50 * level} opacity={0.12 + 0.08 * level} />
        <circle r={40 + 26 * level} opacity={0.22 + 0.12 * level} />
      </g>
      <circle r="34" fill="#fff3b8" />
      <circle r="34" fill="none" stroke="#ffe27a" strokeWidth="3" opacity={0.4 + 0.6 * level} />
    </svg>
  )
}

/**
 * The moon in its current phase. The lit part is a half disc on one side plus an ellipse whose
 * width follows the phase, lit or dark depending on whether the moon is more or less than half full.
 */
export function Moon({ now, className }: { now: number; className?: string }) {
  const phase = moonPhase(now)
  const r = 40
  const waxing = phase < 0.5
  // 1 at new and full moon, 0 at the quarters.
  const bulge = Math.cos(phase * 2 * Math.PI) * r
  const outer = waxing ? 1 : 0
  const inner = phase < 0.25 || phase > 0.75 ? (waxing ? 0 : 1) : waxing ? 1 : 0
  const lit = `M 0 ${-r} A ${r} ${r} 0 0 ${outer} 0 ${r} A ${Math.abs(bulge)} ${r} 0 0 ${inner} 0 ${-r} Z`
  return (
    <svg className={className} viewBox="-100 -100 200 200" aria-hidden="true">
      <circle className="halo" r="64" fill="#dfe6fb" opacity="0.08" />
      <circle r={r} fill="#dfe6fb" opacity="0.14" />
      <path d={lit} fill="#eef2fc" />
    </svg>
  )
}

const STARS = [
  [6, 18, 1.5], [14, 52, 1], [23, 8, 1], [31, 38, 1.5], [44, 14, 1], [52, 46, 1], [61, 24, 1.5],
  [72, 6, 1], [79, 40, 1], [88, 20, 1.5], [95, 50, 1], [38, 62, 1], [66, 58, 1.5], [9, 70, 1], [84, 66, 1],
]

export function Stars({ className }: { className?: string }) {
  return (
    <svg className={cx('stars pointer-events-none absolute inset-0 size-full', className)} aria-hidden="true">
      {STARS.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={`${x}%`} cy={`${y}%`} r={r} fill="#fff" />
      ))}
    </svg>
  )
}

interface ArcProps {
  /** Share of the daylight that has passed, from 0 at sunrise to 1 at sunset. Null at night. */
  progress: number | null
  level: number
  now: number
  rise?: string
  set?: string
}

/**
 * The path of the sun over the day. The sun starts at the horizon and climbs to its place once,
 * when the page opens.
 */
export function Arc({ progress, level, now, rise, set }: ArcProps) {
  const risen = useRisen()
  const clip = `arc${useId().replace(/[^\w-]/g, '')}`
  const night = progress === null
  const t = night ? 0 : risen ? progress : 0

  return (
    <div className="relative">
      <div className="arc relative h-[clamp(8rem,20vh,15rem)]" style={{ '--t': t } as CSSProperties}>
        <svg
          className="absolute inset-0 size-full overflow-visible"
          viewBox="0 0 1000 400"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M 0 360 Q 500 -280 1000 360"
            fill="none"
            stroke="currentColor"
            strokeOpacity={night ? 0.25 : 0.45}
            strokeWidth="2"
            strokeDasharray="1 9"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <defs>
            <clipPath id={clip}>
              {/* The curve's x grows evenly with --t, so the trail ends under the sun. */}
              <rect className="arc-clip" x="-10" y="-400" height="1200" />
            </clipPath>
          </defs>
          {!night && (
            <path
              clipPath={`url(#${clip})`}
              d="M 0 360 Q 500 -280 1000 360"
              fill="none"
              stroke="#fff7d6"
              strokeOpacity="0.9"
              strokeWidth="2.5"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <line
            x1="0"
            x2="1000"
            y1="360"
            y2="360"
            stroke="currentColor"
            strokeOpacity="0.3"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {night ? (
          <Moon now={now} className="absolute top-0 right-[6%] w-24 sm:w-32" />
        ) : (
          <div className="arc-body absolute -translate-1/2">
            <Sun level={level} className="w-28 sm:w-36 lg:w-44" />
          </div>
        )}
      </div>
      {rise && set && (
        <div
          className="mt-2 flex justify-between text-sm font-medium text-sky-ink-2 tabular-nums"
          title="Estimated from your time zone"
        >
          <span>Sunrise {rise}</span>
          <span>Sunset {set}</span>
        </div>
      )}
    </div>
  )
}
