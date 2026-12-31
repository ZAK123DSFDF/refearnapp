"use client"

import React, { useEffect, useRef, useState } from "react"
import { Check, Copy } from "lucide-react"
import { Alert } from "@/components/arc/alert/alert"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { formatCurrency } from "@/util/Formatter"
import { AffiliateCouponData } from "@/lib/types/affiliate/affiliateCouponData"
import styles from "./affiliate-coupon-details.module.css"

interface AffiliateCouponDetailsProps {
  coupon: AffiliateCouponData
}

export function AffiliateCouponDetails({
  coupon,
}: AffiliateCouponDetailsProps) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code)
      setCopied(true)
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  const isDiscountFlat = coupon.discountType === "FLAT_FEE"
  const discountLabel = isDiscountFlat
    ? `${formatCurrency(Number(coupon.discountValue), coupon.currency)} off`
    : `${coupon.discountValue}% off`

  const isCommissionFlat = coupon.commissionType === "FLAT_FEE"
  const rewardLabel = isCommissionFlat
    ? formatCurrency(Number(coupon.commissionValue), coupon.currency)
    : `${coupon.commissionValue}%`

  const unitLabel =
    coupon.durationValue === 1 ? coupon.durationUnit : `${coupon.durationUnit}s`

  return (
    <div className={styles.stack}>
      <div className={styles.codeRow}>
        <div className={styles.codeMeta}>
          <span className={styles.metaLabel}>Coupon code</span>
          <p className={styles.codeValue}>{coupon.code}</p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={copyCode}
        >
          {copied ? (
            <>
              <Check size={14} strokeWidth={1.75} aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
              Copy code
            </>
          )}
        </Button>
      </div>

      <div className={styles.statsGroup}>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>Customer discount</span>
          <p className={styles.statValue}>{discountLabel}</p>
        </div>
        <div className={styles.statCell}>
          <span className={styles.statLabel}>Your reward</span>
          <div className={styles.statBadgeRow}>
            <Badge tone="success" size="lg">
              {rewardLabel}
            </Badge>
          </div>
        </div>
      </div>

      <Alert tone="info" title="How this coupon works">
        Share this code with your audience. When someone uses it at checkout,
        they get the discount and you earn commission for{" "}
        {coupon.durationValue} {unitLabel} of their subscription.
      </Alert>
    </div>
  )
}
