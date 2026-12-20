const RAYS = Array.from({ length: 16 }, (_, i) => i * 22.5)

/** A sun whose rays, glow and color follow `level`, from 0 (no output) to 1 (full output). */
export function Sun({ level }: { level: number }) {
  const core = `color-mix(in oklab, #fff0b3 ${Math.round(level * 75)}%, var(--produced))`
  const tip = 56 + 36 * level
  return (
    <svg className="sky-body" viewBox="-120 -120 240 240" aria-hidden="true">
      <g className="glow" fill="var(--produced)">
        <circle r={54 + 62 * level} opacity={0.05 + 0.1 * level} />
        <circle r={48 + 38 * level} opacity={0.07 + 0.15 * level} />
      </g>
      <g className="rays" stroke="var(--produced)" strokeWidth="5" strokeLinecap="round">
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

const STARS = [
  [-92, -58, 2.5], [-70, 62, 2], [84, -84, 2], [98, 40, 2.5], [-34, -98, 1.75], [46, 92, 1.75],
]

export function Moon() {
  return (
    <svg className="sky-body" viewBox="-120 -120 240 240" aria-hidden="true">
      <g className="stars" fill="var(--glass-ink)">
        {STARS.map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} />
        ))}
      </g>
      <circle className="glow" r="74" fill="var(--glass-ink-2)" opacity="0.1" />
      <path d="M 14 -48 A 50 50 0 1 0 48 20 A 42 42 0 0 1 14 -48 Z" fill="#e9edf8" />
    </svg>
  )
}
