import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useIndicator } from './hooks'
import { controlClass, cx } from './styles'

export function Button({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={cx(controlClass, className)} />
}

const ICONS = {
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  close: 'M6 6l12 12M18 6L6 18',
  down: 'M6 9l6 6 6-6',
}

export function Icon({ name, className }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cx('size-5 shrink-0', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  )
}

interface SegmentedProps<T extends string> {
  label: string
  options: { key: T; name: ReactNode }[]
  value: T
  onChange: (key: T) => void
}

/** Buttons for one choice, with a thumb that slides to the chosen one. */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  const [ref, box] = useIndicator<HTMLDivElement>(value)
  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className="relative inline-flex rounded-full border border-line bg-control p-1"
    >
      {box && (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 rounded-full bg-ink transition-[left,width] duration-300 ease-out-expo"
          style={{ left: box.left, width: box.width }}
        />
      )}
      {options.map(({ key, name }) => (
        <button
          key={key}
          data-active={key === value}
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className={cx(
            'relative min-h-9 rounded-full px-4 font-semibold transition-colors duration-200',
            key === value ? 'text-page' : 'text-ink-2 hover:text-ink',
          )}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

/** A status light and its text. */
export function Light({ tone, children }: { tone: string; children: ReactNode }) {
  const color = { good: 'bg-good', warning: 'bg-warning', critical: 'bg-bad' }[tone] ?? 'bg-ink-2'
  return (
    <span className="inline-flex items-center gap-2">
      <span className="relative flex size-2.5" aria-hidden="true">
        {(tone === 'warning' || tone === 'critical') && (
          <span className={cx('absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping', color)} />
        )}
        <span className={cx('relative size-2.5 rounded-full', color)} />
      </span>
      {children}
    </span>
  )
}

/** "Show as table" below a chart. */
export function TableDetails({ children }: { children: ReactNode }) {
  return (
    <details className="group mt-2">
      <summary className="flex w-fit list-none items-center gap-1.5 rounded-md py-2.5 text-ink-2 transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
        <Icon name="right" className="size-4 transition-transform duration-200 group-open:rotate-90" />
        Show as table
      </summary>
      <div className="max-h-64 overflow-auto motion-safe:group-open:animate-enter">{children}</div>
    </details>
  )
}

