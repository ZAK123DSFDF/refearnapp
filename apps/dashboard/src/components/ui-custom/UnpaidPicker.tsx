"use client"

import React from "react"
import { Calendar, ChevronDown } from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/arc/popover/popover"
import { Button } from "@/components/arc/button/button"
import { Checkbox } from "@/components/arc/checkbox/checkbox"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { Alert } from "@/components/arc/alert/alert"
import { UnpaidMonth } from "@/lib/types/organization/unpaidMonth"
import styles from "./ui-chunk2.module.css"

interface UnpaidSelectProps {
  months: UnpaidMonth[]
  selection: UnpaidMonth[]
  setSelection: React.Dispatch<React.SetStateAction<UnpaidMonth[]>>
  loading: boolean
  error?: string | null
  onApply: () => void
  disabled?: boolean
  open: boolean
  setOpen: React.Dispatch<React.SetStateAction<boolean>>
}

const monthLabelFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})

export default function UnpaidSelect({
  months,
  selection,
  setSelection,
  loading,
  error,
  onApply,
  disabled,
  open,
  setOpen,
}: UnpaidSelectProps) {
  const toggle = (m: UnpaidMonth) => {
    setSelection((prev) =>
      prev.some((x) => x.month === m.month && x.year === m.year)
        ? prev.filter((x) => !(x.month === m.month && x.year === m.year))
        : [...prev, m]
    )
  }

  const handleApply = () => {
    onApply()
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="secondary" disabled={disabled}>
          <Calendar size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>
            {selection.length > 0
              ? `Unpaid months (${selection.length})`
              : "Unpaid months"}
          </span>
          <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </PopoverTrigger>

      <PopoverContent align="start" className={styles.unpaidPopover}>
        <div className={styles.unpaidStack}>
          <p className={styles.unpaidTitle}>Select unpaid months</p>

          {error ? (
            <Alert tone="danger" title="Could not load months">
              {error}
            </Alert>
          ) : loading ? (
            <Skeleton lines={4} label="Loading unpaid months" />
          ) : months.length === 0 ? (
            <p className={styles.confirmHint}>No unpaid months found.</p>
          ) : (
            <div className={styles.unpaidList}>
              {months.map((m) => {
                const id = `${m.year}-${m.month}`
                const checked = selection.some(
                  (x) => x.month === m.month && x.year === m.year
                )
                const label = monthLabelFormatter.format(
                  new Date(Date.UTC(m.year, m.month - 1, 1))
                )
                return (
                  <div key={id} className={styles.unpaidRow}>
                    <Checkbox
                      id={`unpaid-${id}`}
                      checked={checked}
                      onCheckedChange={() => toggle(m)}
                      label={label}
                    />
                  </div>
                )
              })}
            </div>
          )}

          <div className={styles.unpaidFooter}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleApply}
              disabled={selection.length === 0 || loading}
            >
              Apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
