import { useEffect, useState } from 'react'
import type { Energy, Overview } from './api'

const DAY_MS = 86_400_000
/** Minutes of twilight before sunrise and after sunset, when the sky still has colour. */
const TWILIGHT = 50

type Rgb = [number, number, number]

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const hex = (color: Rgb) => `#${color.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as Rgb

/** Relative luminance, for picking a text colour that reads on the sky. */
function luminance([r, g, b]: Rgb) {
  const channel = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** The colours of the sky from sunrise (0) to sunset (1), top and horizon. */
const DAY: { t: number; top: string; bottom: string }[] = [
  { t: 0, top: '#3a4a8c', bottom: '#f6a88a' },
  { t: 0.1, top: '#5e9ade', bottom: '#f7d3b4' },
  { t: 0.28, top: '#5aa6ea', bottom: '#c3e3f8' },
  { t: 0.5, top: '#4e9fe8', bottom: '#b6ddf7' },
  { t: 0.72, top: '#5aa2e3', bottom: '#d0e6f3' },
  { t: 0.9, top: '#6d86c8', bottom: '#f8c58f' },
  { t: 1, top: '#4b3b86', bottom: '#ef8a68' },
]
const NIGHT = { top: '#070c20', bottom: '#1b2650' }
const CLOUD = { top: '#8996a8', bottom: '#c9d0d9' }
const INK = rgb('#0b1a33')
const WHITE = rgb('#ffffff')

function daySky(t: number) {
  const next = DAY.findIndex((key) => key.t >= t)
  if (next <= 0) return { top: rgb(DAY[0].top), bottom: rgb(DAY[0].bottom) }
  const a = DAY[next - 1]
  const b = DAY[next]
  const share = (t - a.t) / (b.t - a.t)
  return { top: mix(rgb(a.top), rgb(b.top), share), bottom: mix(rgb(a.bottom), rgb(b.bottom), share) }
}

export interface Sky {
  /** Share of the daylight that has passed, from 0 at sunrise to 1 at sunset. Null at night. */
  progress: number | null
  top: string
  bottom: string
  /** Text on the sky, and quieter text. */
  ink: string
  ink2: string
  /** The sky is light, so text and lines on it are dark. */
  light: boolean
}

/**
 * The sky over the panels: its colour follows the time of day, and turns grey when they produce
 * much less than a clear sky would give at this hour. `level` is the output as a share of capacity.
 */
export function skyAt(sun: Overview['sun'], now: number, level: number | null): Sky {
  let progress: number | null = 0.5
  let top: Rgb | undefined
  let bottom: Rgb | undefined
  if (!sun) {
    // Without sun times the panels tell whether there is light.
    progress = level === 0 ? null : 0.5
  }
  if (sun) {
    const start = Date.parse(sun.rise)
    const length = Date.parse(sun.set) - start
    // Time of day only, because a page left open keeps the sun times of an older day.
    const since = (((now - start) % DAY_MS) + DAY_MS) % DAY_MS
    progress = since > length ? null : since / length
    if (progress === null) {
      const afterSet = (since - length) / 60_000
      const beforeRise = (DAY_MS - since) / 60_000
      const night = { top: rgb(NIGHT.top), bottom: rgb(NIGHT.bottom) }
      const edge = afterSet < beforeRise ? daySky(1) : daySky(0)
      const share = Math.min(1, Math.min(afterSet, beforeRise) / TWILIGHT)
      top = mix(edge.top, night.top, share)
      bottom = mix(edge.bottom, night.bottom, share)
    }
  }
  if (progress === null) {
    top ??= rgb(NIGHT.top)
    bottom ??= rgb(NIGHT.bottom)
  } else {
    ;({ top, bottom } = daySky(progress))
    // A clear sky gives roughly sin(πt) of the capacity at most; far below that, it is cloudy.
    const clear = Math.sin(Math.PI * progress)
    if (level != null && clear > 0.2) {
      const cloud = Math.max(0, Math.min(1, 1 - level / (0.75 * clear))) * 0.6
      top = mix(top, rgb(CLOUD.top), cloud)
      bottom = mix(bottom, rgb(CLOUD.bottom), cloud)
    }
  }

  // Text sits in the lower part of the sky, so it is measured against the colour there.
  const behind = mix(top!, bottom!, 0.55)
  const light = contrast(behind, INK) > contrast(behind, WHITE)
  const ink = light ? INK : WHITE
  return {
    progress,
    top: hex(top!),
    bottom: hex(bottom!),
    ink: hex(ink),
    ink2: hex(mix(ink, behind, light ? 0.22 : 0.18)),
    light,
  }
}

/** The current time, updated every minute so that the sky changes on a page left open. */
export function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

/** The newest power reading of a day, in W. */
export function lastReading(energy: Energy | undefined) {
  const values = energy?.unit === 'W' ? (energy.series.produced ?? []) : []
  const index = values.findLastIndex((value) => value != null)
  return index < 0 ? null : { value: values[index] ?? 0, time: energy!.labels[index] }
}

/** "08:46" from a time in the system's zone, rounded to 10 minutes because it is an estimate. */
export function roughTime(time: string) {
  const minutes = Math.round((Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16))) / 10) * 10
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Age of the moon as a share of its cycle: 0 new, 0.5 full. */
export function moonPhase(now: number) {
  const knownNew = Date.UTC(2000, 0, 6, 18, 14)
  const cycle = 29.530588853 * DAY_MS
  return ((((now - knownNew) % cycle) + cycle) % cycle) / cycle
}

/** The colours a static page uses before the system has loaded. */
export const PLAIN_SKY = skyAt(null, 0, null)
