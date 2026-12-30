import { useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { OrderBy } from "@/lib/types/analytics/orderTypes"

type OrderDir = "asc" | "desc"

export function useQueryFilter<TOrderBy extends string = OrderBy>(
  keys: {
    yearKey?: string
    monthKey?: string
    startDateKey?: string
    endDateKey?: string
    orderByKey?: string
    orderDirKey?: string
    offsetKey?: string
    emailKey?: string
    pendingOnlyKey?: string
  } = {},
  options: { debounceMs?: number } = {}
) {
  const {
    yearKey = "year",
    monthKey = "month",
    startDateKey = "startDate",
    endDateKey = "endDate",
    orderByKey = "orderBy",
    orderDirKey = "orderDir",
    offsetKey = "page",
    emailKey = "email",
    pendingOnlyKey = "pendingOnly",
  } = keys

  const { debounceMs = 400 } = options
  const router = useRouter()
  const searchParams = useSearchParams()
  const paramsString = searchParams.toString()

  const derivedFilters = useMemo(() => {
    const sp = new URLSearchParams(paramsString)
    return {
      year: sp.get(yearKey) ? Number(sp.get(yearKey)) : undefined,
      month: sp.get(monthKey) ? Number(sp.get(monthKey)) : undefined,
      startDate: sp.get(startDateKey) || undefined,
      endDate: sp.get(endDateKey) || undefined,
      orderBy: (sp.get(orderByKey) as TOrderBy) ?? undefined,
      orderDir: (sp.get(orderDirKey) as OrderDir) ?? undefined,
      offset: sp.get(offsetKey) ? Number(sp.get(offsetKey)) : undefined,
      email: sp.get(emailKey) || undefined,
      pendingOnly: sp.get(pendingOnlyKey) === "true",
    }
  }, [
    paramsString,
    yearKey,
    monthKey,
    startDateKey,
    endDateKey,
    orderByKey,
    orderDirKey,
    offsetKey,
    emailKey,
    pendingOnlyKey,
  ])

  const [filters, setFiltersState] = useState(derivedFilters)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Keep local state in sync when another component updates the shared URL date range
  useEffect(() => {
    setFiltersState(derivedFilters)
  }, [derivedFilters])

  const setFilters = useCallback(
    (newFilters: Partial<typeof derivedFilters>) => {
      const applyUpdate = () => {
        const merged = { ...derivedFilters, ...newFilters }
        if ("year" in newFilters && merged.year === undefined) {
          merged.month = undefined
        }
        setFiltersState(merged)

        const newParams = new URLSearchParams(paramsString)

        if (merged.pendingOnly !== undefined && "pendingOnly" in newFilters) {
          newParams.set(pendingOnlyKey, String(merged.pendingOnly))
        }
        if (merged.year !== undefined) {
          newParams.set(yearKey, String(merged.year))
        } else {
          newParams.delete(yearKey)
        }
        if (merged.month !== undefined) {
          newParams.set(monthKey, String(merged.month))
        } else {
          newParams.delete(monthKey)
        }
        if (merged.startDate) {
          newParams.set(startDateKey, merged.startDate)
        } else {
          newParams.delete(startDateKey)
        }
        if (merged.endDate) {
          newParams.set(endDateKey, merged.endDate)
        } else {
          newParams.delete(endDateKey)
        }
        if (merged.orderBy) {
          newParams.set(orderByKey, merged.orderBy)
        } else {
          newParams.delete(orderByKey)
          newParams.delete(orderDirKey)
        }
        if (merged.orderDir && merged.orderBy) {
          newParams.set(orderDirKey, merged.orderDir)
        } else {
          newParams.delete(orderDirKey)
        }
        if (merged.offset !== undefined) {
          newParams.set(offsetKey, String(merged.offset))
        } else {
          newParams.delete(offsetKey)
        }
        if (merged.email !== undefined && merged.email !== "") {
          newParams.set(emailKey, merged.email)
        } else {
          newParams.delete(emailKey)
        }

        const qs = newParams.toString()
        router.push(qs ? `?${qs}` : "?", { scroll: false })
      }

      if ("email" in newFilters) {
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(applyUpdate, debounceMs)
      } else {
        applyUpdate()
      }
    },
    [
      derivedFilters,
      paramsString,
      debounceMs,
      router,
      yearKey,
      monthKey,
      startDateKey,
      endDateKey,
      orderByKey,
      orderDirKey,
      offsetKey,
      emailKey,
      pendingOnlyKey,
    ]
  )

  return { filters, setFilters }
}
