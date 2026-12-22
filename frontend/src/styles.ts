import type { Metric } from './api'

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

/** Full class names, so that Tailwind finds them. */
export const METRIC_BG: Record<Metric, string> = {
  produced: 'bg-produced',
  consumed: 'bg-consumed',
  exported: 'bg-exported',
  imported: 'bg-imported',
  charge: 'bg-produced',
  discharge: 'bg-consumed',
}

export const glass = 'glass bg-glass text-glass-ink'
export const heading = 'font-display font-semibold tracking-[-0.01em]'

const control =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-control px-3.5 font-medium ' +
  'transition duration-150 ease-out-soft hover:border-ink-2 active:scale-[0.97] ' +
  'disabled:pointer-events-none disabled:opacity-40'
export const controlClass = control

export const linkClass =
  'rounded-sm font-medium underline decoration-ink-2/50 underline-offset-[0.2em] transition-colors hover:decoration-current'

export const tipClass = 'rounded-lg bg-glass-ink px-3 py-2 text-sm text-glass shadow-lg shadow-black/25'
export const quietClass = 'max-w-[60ch] text-ink-2'

/** Defaults for tables, in index.css. Utilities on cells override them. */
export const tableClass = 'data-table'

/** The header of a month or day opened inside a comparison view. */
export const headClass = 'flex flex-wrap items-center gap-x-5 gap-y-2 max-sm:justify-between'
export const headTitle = `${heading} min-w-[min(100%,14rem)] flex-1 text-xl leading-snug max-sm:order-1 max-sm:basis-full`
export const headSub = 'block font-sans text-base font-normal text-ink-2'
