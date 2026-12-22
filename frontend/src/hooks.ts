import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

/** False on the first frame and true after it, so that values can grow from zero once. */
export function useRisen() {
  const [risen, setRisen] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setRisen(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  return risen
}

/** Whether the person allows animation, for charts that can't follow CSS. */
export function useMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const query = matchMedia('(prefers-reduced-motion: reduce)')
      query.addEventListener('change', onChange)
      return () => query.removeEventListener('change', onChange)
    },
    () => !matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
}

/** Props for chart parts: a short animation when the data changes, none if motion is reduced. */
export function useChartMotion() {
  const motion = useMotion()
  return { isAnimationActive: motion, animationDuration: 450, animationEasing: 'ease-out' } as const
}

/**
 * The place of the element marked `data-active` inside the returned ref, so that a thumb can slide to it.
 * It is measured again when the list changes size, as when the fonts load.
 */
export function useIndicator<T extends HTMLElement>(active: string) {
  const ref = useRef<T>(null)
  const [box, setBox] = useState<{ left: number; width: number } | null>(null)
  useLayoutEffect(() => {
    const list = ref.current
    if (!list) return
    const measure = () => {
      const item = list.querySelector<HTMLElement>('[data-active="true"]')
      setBox(item ? { left: item.offsetLeft, width: item.offsetWidth } : null)
    }
    measure()
    // The items change width when the font loads, even where the list as a whole doesn't.
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    for (const item of list.children) observer.observe(item)
    let live = true
    void document.fonts.ready.then(() => live && measure())
    return () => {
      live = false
      observer.disconnect()
    }
  }, [active])
  return [ref, box] as const
}
