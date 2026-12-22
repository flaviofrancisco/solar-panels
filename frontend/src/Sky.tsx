import { useId, type CSSProperties } from 'react'
import { useRisen } from './hooks'

const RAYS = Array.from({ length: 16 }, (_, i) => i * 22.5)

/** A sun whose rays, glow and color follow `level`, from 0 (no output) to 1 (full output). */
export function Sun({ level, className }: { level: number; className?: string }) {
  const core = `color-mix(in oklab, #fff0b3 ${Math.round(level * 75)}%, var(--color-produced))`
  const tip = 56 + 36 * level
  return (
    <svg className={className} viewBox="-120 -120 240 240" aria-hidden="true">
      <g className="glow" fill="var(--color-produced)">
        <circle r={54 + 62 * level} opacity={0.05 + 0.1 * level} />
        <circle r={48 + 38 * level} opacity={0.07 + 0.15 * level} />
      </g>
      <g className="rays" stroke="var(--color-produced)" strokeWidth="5" strokeLinecap="round">
        {RAYS.map((angle, i) => (
          <line
            key={angle}
            transform={`rotate(${angle})`}
            y1="-50"
            y2={-(i % 2 ? 50 + (tip - 50) * 0.6 : tip)}
            opacity={0.45 + 0.55 * level}
          />
        ))}
      </g>
      <circle r="38" fill={core} />
    </svg>
  )
}

export function Moon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="-120 -120 240 240" aria-hidden="true">
      <circle className="glow" r="74" fill="var(--color-glass-ink-2)" opacity="0.1" />
      <path d="M 14 -48 A 50 50 0 1 0 48 20 A 42 42 0 0 1 14 -48 Z" fill="#e9edf8" />
    </svg>
  )
}

const STARS = [
  [6, 18, 1.5], [14, 52, 1], [23, 8, 1], [31, 38, 1.5], [44, 14, 1], [52, 46, 1], [61, 24, 1.5],
  [72, 6, 1], [79, 40, 1], [88, 20, 1.5], [95, 50, 1], [38, 62, 1], [66, 58, 1.5],
]

export function Stars() {
  return (
    <svg className="stars absolute inset-0 size-full" aria-hidden="true">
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
  rise?: string
  set?: string
}

/**
 * The path of the sun over the day. The sun starts at the horizon and climbs to its place once,
 * when the page opens.
 */
export function Arc({ progress, level, rise, set }: ArcProps) {
  const risen = useRisen()
  const clip = `arc${useId().replace(/[^\w-]/g, '')}`
  const night = progress === null
  const t = night ? 0 : risen ? progress : 0

  return (
    <div className="relative">
      <div className="arc relative h-36 sm:h-48 lg:h-56" style={{ '--t': t } as CSSProperties}>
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
            strokeOpacity={night ? 0.18 : 0.28}
            strokeWidth="1.5"
            strokeDasharray="2 7"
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
              stroke="var(--color-produced)"
              strokeOpacity="0.85"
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
            strokeOpacity="0.35"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {night ? (
          <Moon className="absolute top-0 right-[8%] w-24 sm:w-32" />
        ) : (
          <div className="arc-body absolute -translate-1/2">
            <Sun level={level} className="w-24 sm:w-32 lg:w-40" />
          </div>
        )}
      </div>
      {rise && set && (
        <div
          className="mt-2 flex justify-between text-sm text-ink-2 tabular-nums"
          title="Estimated from your time zone"
        >
          <span>Sunrise {rise}</span>
          <span>Sunset {set}</span>
        </div>
      )}
    </div>
  )
}

