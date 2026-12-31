"use client"

import { useMemo } from "react"
import { ArrowDown, ArrowDownUp, ArrowUp } from "lucide-react"
import { Select } from "@/components/arc/select/select"
import { Button } from "@/components/arc/button/button"
import { OrderDir, OrderBy } from "@/lib/types/analytics/orderTypes"
import styles from "./ui-chunk1.module.css"

interface Props<T extends string> {
  value: { orderBy?: T; orderDir?: OrderDir }
  onChange: (orderBy?: T, orderDir?: OrderDir) => void
  affiliate: boolean
  options?: OrderBy[]
}

const ALL_OPTIONS: Record<OrderBy, string> = {
  none: "Default order",
  sales: "Sales",
  commission: "Commission",
  clickToSignupRate: "Click to signup rate",
  signupToPaidRate: "Signup to paid rate",
  signups: "Signups",
  visits: "Visits",
  name: "Name",
  commissionPaid: "Commission paid",
  commissionUnpaid: "Commission unpaid",
  suspicionScore: "Risk score",
  email: "Email",
  code: "Coupon code",
  createdAt: "Date created",
}

export default function OrderSelect<T extends string>({
  value,
  onChange,
  options,
}: Props<T>) {
  const isNone = !value.orderBy || value.orderBy === "none"
  const activeDir = value.orderDir ?? undefined

  const filteredOptions = useMemo(() => {
    if (!options) {
      const defaultKeys: OrderBy[] = [
        "none",
        "sales",
        "commission",
        "clickToSignupRate",
        "signupToPaidRate",
        "signups",
        "visits",
        "email",
        "commissionPaid",
        "commissionUnpaid",
        "suspicionScore",
      ]
      return defaultKeys.map((key) => ({ value: key, label: ALL_OPTIONS[key] }))
    }
    const activeKeys = options.includes("none")
      ? options
      : (["none", ...options] as OrderBy[])
    return activeKeys.map((key) => ({
      value: key,
      label: ALL_OPTIONS[key] || key.charAt(0).toUpperCase() + key.slice(1),
    }))
  }, [options])

  const cycleDirection = () => {
    if (!activeDir) {
      onChange(value.orderBy, "asc")
    } else if (activeDir === "asc") {
      onChange(value.orderBy, "desc")
    } else {
      onChange(value.orderBy, undefined)
    }
  }

  const directionLabel = !activeDir
    ? "Cycle sort direction"
    : activeDir === "asc"
      ? "Sort direction: ascending. Switch to descending"
      : "Sort direction: descending. Clear direction"

  return (
    <div className={styles.orderGroup}>
      <div className={styles.orderSelectSlot}>
        <Select
          label="Sort by"
          placeholder="Sort by"
          options={filteredOptions}
          value={value.orderBy ?? "none"}
          onValueChange={(val) => {
            if (val === "none") {
              onChange(undefined, undefined)
            } else {
              onChange(val as T, value.orderDir)
            }
          }}
        />
      </div>

      <Button
        type="button"
        variant="secondary"
        iconOnly
        disabled={isNone}
        aria-label={directionLabel}
        aria-pressed={Boolean(activeDir)}
        onClick={cycleDirection}
        className={activeDir ? styles.orderDirActive : undefined}
      >
        {!activeDir && (
          <ArrowDownUp size={15} strokeWidth={1.75} aria-hidden="true" />
        )}
        {activeDir === "asc" && (
          <ArrowUp size={15} strokeWidth={1.75} aria-hidden="true" />
        )}
        {activeDir === "desc" && (
          <ArrowDown size={15} strokeWidth={1.75} aria-hidden="true" />
        )}
      </Button>
    </div>
  )
}
