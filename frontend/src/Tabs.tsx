import { useId, type KeyboardEvent, type ReactNode } from 'react'
import { useIndicator } from './hooks'
import { cx } from './styles'

interface Props<T extends string> {
  label: string
  tabs: { key: T; name: string }[]
  active: T
  onChange: (key: T) => void
  children: ReactNode
  /** Classes of the panel, such as a minimum height. */
  className?: string
}

export function Tabs<T extends string>({ label, tabs, active, onChange, children, className }: Props<T>) {
  const id = useId()
  const [list, box] = useIndicator<HTMLDivElement>(active)

  function onKeyDown(event: KeyboardEvent) {
    const index = tabs.findIndex((tab) => tab.key === active)
    const target = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    onChange(tabs[target].key)
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[target].focus()
  }

  return (
    <section className="min-w-0">
      <div className="-mx-1 mb-4 overflow-x-auto px-1 [scrollbar-width:none]">
        <div
          className="relative flex w-max min-w-full gap-5 border-b border-line sm:gap-7"
          role="tablist"
          aria-label={label}
          ref={list}
          onKeyDown={onKeyDown}
        >
          {tabs.map(({ key, name }) => (
            <button
              key={key}
              role="tab"
              id={`${id}-${key}`}
              data-active={key === active}
              aria-selected={key === active}
              aria-controls={`${id}-panel`}
              tabIndex={key === active ? 0 : -1}
              onClick={() => onChange(key)}
              className={cx(
                'min-h-12 rounded-t-md whitespace-nowrap transition-colors duration-200 focus-visible:outline-offset-[-3px] max-sm:text-[0.9375rem]',
                key === active ? 'font-bold text-ink' : 'font-medium text-ink-2 hover:text-ink',
              )}
            >
              {name}
            </button>
          ))}
          {box && (
            <span
              aria-hidden="true"
              className="absolute -bottom-px h-[3px] rounded-full bg-produced transition-[left,width] duration-300 ease-out-expo"
              style={{ left: box.left, width: box.width }}
            />
          )}
        </div>
      </div>
      <div
        key={active}
        className={cx('motion-safe:animate-enter', className)}
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-${active}`}
      >
        {children}
      </div>
    </section>
  )
}
