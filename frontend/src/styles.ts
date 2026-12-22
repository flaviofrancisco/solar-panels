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

/** The width and side margins of every page. */
export const shell = 'mx-auto w-full max-w-[90rem] px-[clamp(1.25rem,3vw,2.5rem)]'

export const heading = 'font-bold tracking-[-0.015em]'

/** A section on the paper. There are no cards: sections are separated by space and a rule. */
export const sectionClass = 'grid min-w-0 gap-4'
export const sectionTitle = 'text-lg font-bold tracking-[-0.01em]'

const control =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line bg-control px-4 font-semibold ' +
  'transition duration-150 ease-out-soft hover:border-ink-2 active:scale-[0.97] ' +
  'disabled:pointer-events-none disabled:opacity-40'
export const controlClass = control

/** A button that sits on the sky. */
export const skyButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 font-semibold text-sky-ink ' +
  'bg-sky-ink/10 transition duration-150 ease-out-soft hover:bg-sky-ink/18 active:scale-[0.97] ' +
  'disabled:pointer-events-none disabled:opacity-50'

export const linkClass =
  'rounded-sm font-semibold underline decoration-ink-2/40 underline-offset-[0.2em] transition-colors hover:decoration-current'

export const tipClass = 'rounded-xl bg-ink px-3 py-2 text-sm text-page shadow-lg shadow-black/20'
export const quietClass = 'max-w-[62ch] text-ink-2'

/** Defaults for tables, in index.css. Utilities on cells override them. */
export const tableClass = 'data-table'

/** The header of a month or day opened inside a comparison view. */
export const headClass = 'flex flex-wrap items-center gap-x-5 gap-y-2 max-sm:justify-between'
export const headTitle = `${heading} min-w-[min(100%,14rem)] flex-1 text-xl leading-snug max-sm:order-1 max-sm:basis-full`
export const headSub = 'block text-base font-normal tracking-normal text-ink-2'
