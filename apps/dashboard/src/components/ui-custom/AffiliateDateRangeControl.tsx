"use client"

import { useRef, type CSSProperties } from "react"
import { useAtomValue } from "jotai"
import {
  DateRangePicker,
  type DateRange,
} from "@/components/arc/date-range-picker/date-range-picker"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import { yearSelectCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import { YearSelectCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/YearSelectCustomizationOptions"
import { toIsoDay } from "@/util/dateRange"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

function parseLocalIso(iso?: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y!, m! - 1, d!)
}

export function AffiliateDateRangeControl({
  affiliate = true,
  isPreview = false,
  startDateKey = "startDate",
  endDateKey = "endDate",
}: {
  affiliate?: boolean
  isPreview?: boolean
  startDateKey?: string
  endDateKey?: string
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const { filters, setFilters } = useQueryFilter({
    startDateKey,
    endDateKey,
  })
  const custom = useAtomValue(yearSelectCustomizationAtom)

  const start = parseLocalIso(filters.startDate)
  const end = parseLocalIso(filters.endDate)
  const value: DateRange | null = start && end ? { start, end } : null

  const styleVars: CSSProperties | undefined = affiliate
    ? ({
        ...(custom.yearSelectBackgroundColor
          ? { "--surface-raised": custom.yearSelectBackgroundColor }
          : {}),
        ...(custom.yearSelectTextColor
          ? { "--foreground": custom.yearSelectTextColor }
          : {}),
        ...(custom.yearSelectActiveBorderColor
          ? { "--border": custom.yearSelectActiveBorderColor }
          : {}),
      } as CSSProperties)
    : undefined

  return (
    <div ref={wrapRef} className={styles.datePickerWrap} style={styleVars}>
      {isPreview && <YearSelectCustomizationOptions triggerSize="w-6 h-6" />}
      <DateRangePicker
        label="Date range"
        placeholder="Last 30 days"
        value={value}
        boundary={() =>
          wrapRef.current?.closest<HTMLElement>("[data-preview-canvas]") ?? null
        }
        onChange={(next) =>
          setFilters({
            startDate: toIsoDay(next.start),
            endDate: toIsoDay(next.end),
            year: undefined,
            month: undefined,
          })
        }
      />
    </div>
  )
}
