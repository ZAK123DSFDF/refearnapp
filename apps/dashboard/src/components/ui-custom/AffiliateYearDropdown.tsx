"use client"

import type { CSSProperties } from "react"
import { Calendar } from "lucide-react"
import { useAtomValue } from "jotai"
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu"
import { yearSelectCustomizationAtom } from "@/store/DashboardCustomizationAtom"

type AffiliateYearDropdownProps = {
  year?: number
  onChange: (year: number) => void
  affiliate?: boolean
  years?: number[]
}

const DEFAULT_YEARS = [2026, 2025, 2024, 2023]

export function AffiliateYearDropdown({
  year,
  onChange,
  affiliate = true,
  years = DEFAULT_YEARS,
}: AffiliateYearDropdownProps) {
  const custom = useAtomValue(yearSelectCustomizationAtom)
  const selectedYear = year ?? years[0]!

  const styleVars: CSSProperties | undefined = affiliate
    ? ({
        ...(custom.yearSelectBackgroundColor
          ? { "--surface": custom.yearSelectBackgroundColor }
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
    <div style={styleVars}>
      <DropdownMenu
        label={String(selectedYear)}
        icon={<Calendar size={16} strokeWidth={1.75} aria-hidden="true" />}
        items={years.map((y) => ({
          label: String(y),
          onSelect: () => onChange(y),
        }))}
      />
    </div>
  )
}
