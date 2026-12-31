"use client"

import React, { useMemo } from "react"
import { Select } from "@/components/arc/select/select"
import styles from "./ui-chunk2.module.css"

interface Props {
  value: { year?: number; month?: number }
  onChange: (year?: number, month?: number) => void
  disabled?: boolean
  isPreview?: boolean
  affiliate: boolean
}

const MONTH_OPTIONS = [
  { value: "all", label: "All months" },
  { value: "1", label: "Jan" },
  { value: "2", label: "Feb" },
  { value: "3", label: "Mar" },
  { value: "4", label: "Apr" },
  { value: "5", label: "May" },
  { value: "6", label: "Jun" },
  { value: "7", label: "Jul" },
  { value: "8", label: "Aug" },
  { value: "9", label: "Sep" },
  { value: "10", label: "Oct" },
  { value: "11", label: "Nov" },
  { value: "12", label: "Dec" },
]

export default function MonthSelect({
  value,
  onChange,
  disabled,
  isPreview = false,
}: Props) {
  const yearOptions = useMemo(() => {
    const startYear = 2020
    const currentYear = new Date().getFullYear()
    const years = Array.from(
      { length: currentYear - startYear + 1 },
      (_, i) => currentYear - i
    )
    return [
      { value: "all", label: "All years" },
      ...years.map((y) => ({ value: String(y), label: String(y) })),
    ]
  }, [])

  return (
    <div className={styles.monthSelectGroup}>
      <div
        className={`${styles.monthSelectSlot} ${isPreview ? styles.monthSelectCompact : ""}`}
      >
        <Select
          label="Year"
          placeholder="All years"
          options={yearOptions}
          value={value.year ? String(value.year) : "all"}
          disabled={disabled}
          onValueChange={(yearVal) =>
            onChange(
              yearVal === "all" ? undefined : parseInt(yearVal, 10),
              value.month
            )
          }
        />
      </div>

      <div
        className={`${styles.monthSelectSlot} ${isPreview ? styles.monthSelectCompact : ""}`}
      >
        <Select
          label="Month"
          placeholder="All months"
          options={MONTH_OPTIONS}
          value={value.month ? String(value.month) : "all"}
          disabled={!value.year || disabled}
          onValueChange={(monthVal) =>
            onChange(
              value.year,
              monthVal === "all" ? undefined : parseInt(monthVal, 10)
            )
          }
        />
      </div>
    </div>
  )
}
