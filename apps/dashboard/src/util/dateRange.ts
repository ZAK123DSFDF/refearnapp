export type ResolvedDateRange = {
  start: Date
  end: Date
  prevStart: Date
  prevEnd: Date
  startKey: string
  endKey: string
  bucket: "day" | "week"
  days: number
}

const DAY_MS = 86_400_000

function parseIsoDay(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [y, m, d] = value.split("-").map(Number)
  const date = new Date(Date.UTC(y!, m! - 1, d!))
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m! - 1 ||
    date.getUTCDate() !== d
  ) {
    return null
  }
  return date
}

export function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  )
}

export function endOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      23,
      59,
      59,
      999
    )
  )
}

export function toIsoDay(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function toUtcIsoDay(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, "0")
  const d = String(date.getUTCDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function resolveDateRangeFromParams(
  searchParams: URLSearchParams
): ResolvedDateRange {
  const parsedStart = parseIsoDay(searchParams.get("startDate"))
  const parsedEnd = parseIsoDay(searchParams.get("endDate"))

  let start: Date
  let end: Date

  if (parsedStart && parsedEnd) {
    start =
      parsedStart <= parsedEnd
        ? startOfUtcDay(parsedStart)
        : startOfUtcDay(parsedEnd)
    end =
      parsedStart <= parsedEnd
        ? endOfUtcDay(parsedEnd)
        : endOfUtcDay(parsedStart)
  } else {
    const yearParam = searchParams.get("year")
    const monthParam = searchParams.get("month")
    const year = yearParam ? Number(yearParam) : undefined
    const month = monthParam ? Number(monthParam) : undefined

    if (year && Number.isFinite(year)) {
      if (month && Number.isFinite(month) && month >= 1 && month <= 12) {
        start = new Date(Date.UTC(year, month - 1, 1))
        end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999))
      } else {
        start = new Date(Date.UTC(year, 0, 1))
        end = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999))
      }
    } else {
      const todayUtc = startOfUtcDay(new Date())
      end = endOfUtcDay(todayUtc)
      start = new Date(todayUtc.getTime() - 29 * DAY_MS)
    }
  }

  const startDay = startOfUtcDay(start)
  const endDay = startOfUtcDay(end)
  const days = Math.max(
    1,
    Math.round((endDay.getTime() - startDay.getTime()) / DAY_MS) + 1
  )

  const prevEnd = endOfUtcDay(new Date(startDay.getTime() - DAY_MS))
  const prevStart = startOfUtcDay(new Date(startDay.getTime() - days * DAY_MS))

  return {
    start,
    end,
    prevStart,
    prevEnd,
    startKey: toUtcIsoDay(startDay),
    endKey: toUtcIsoDay(endDay),
    bucket: days > 92 ? "week" : "day",
    days,
  }
}

export function formatPctDelta(
  current: number,
  previous: number
): string | undefined {
  if (previous <= 0 && current <= 0) return undefined
  if (previous <= 0 && current > 0) return "New"
  const pct = Math.round(((current - previous) / previous) * 100)
  if (pct === 0) return "0%"
  return pct > 0 ? `+${pct}%` : `${pct}%`
}
