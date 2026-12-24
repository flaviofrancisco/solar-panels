import { useEffect, useRef, useState } from 'react'

export type Metric = 'produced' | 'consumed' | 'imported' | 'exported' | 'charge' | 'discharge'
export type Totals = Partial<Record<Metric, number>>

export interface Status {
  missing: string[]
  demo: boolean
}

export interface Overview {
  system: {
    capacity_kw: number | null
    created: string | null
    light: number | null
    kind: 'storage' | 'meter' | 'ecu'
  }
  today: string
  /** Estimated from the time zone. Null when that isn't possible. */
  sun: { rise: string; set: string } | null
  battery: { soc: number; time: string | null } | null
  updated: number | null
  warning: string | null
  calls_this_month: number
}

export interface Energy {
  unit: 'W' | 'kWh'
  labels: string[]
  series: Partial<Record<Metric, (number | null)[]>>
  totals: Totals
  /** kWh in each hour, only for one day. Null when there are no readings. */
  hours?: Partial<Record<Metric, (number | null)[]>>
}

/** Totals of one day. A metric is null when the system sent nothing. */
export type Day = { date: string } & Partial<Record<Metric, number | null>>

/** When a saved day's output started and ended. Hours are null when the system sent nothing. */
export interface SunDay {
  date: string
  first: string | null
  last: string | null
  hours: number | null
}

export interface Panel {
  inverter: string
  channel: string
  energy: number
}

export interface Result<T> {
  data?: T
  error?: string
  loading: boolean
}

/** Loads `path` (nothing when null). Raising `refresh` asks APsystems for new data once. */
export function useApi<T>(path: string | null, refresh = 0): Result<T> {
  const [state, setState] = useState<{ data?: T; error?: string; done: string }>({
    done: '',
  })
  const lastRefresh = useRef(refresh)
  const request = `${path}#${refresh}`

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const force = refresh !== lastRefresh.current
    lastRefresh.current = refresh
    const url = force ? `${path}${path.includes('?') ? '&' : '?'}refresh=true` : path

    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal })
        const body = await response.json().catch(() => null)
        if (!response.ok || body === null) {
          const detail = body?.detail
          throw new Error(
            typeof detail === 'string'
              ? detail
              : "The backend isn't responding. Check that it is running.",
          )
        }
        setState({ data: body, done: request })
      } catch (error) {
        if (controller.signal.aborted) return
        const message = error instanceof Error ? error.message : String(error)
        setState((previous) => ({ data: previous.data, error: message, done: request }))
      }
    }
    void load()
    return () => controller.abort()
  }, [path, refresh, request])

  return { data: state.data, error: state.error, loading: path !== null && state.done !== request }
}

export function amount(value: number): string {
  const digits = value < 10 ? 2 : value < 100 ? 1 : 0
  return value.toLocaleString('en', { maximumFractionDigits: digits })
}

/** Power in W as text. */
export const watts = (value: number) =>
  value >= 1000 ? `${(value / 1000).toFixed(2)} kW` : `${Math.round(value)} W`

export const kwh = (value: number) => `${amount(value)} kWh`
