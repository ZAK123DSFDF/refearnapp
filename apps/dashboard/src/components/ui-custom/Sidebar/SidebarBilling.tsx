"use client"

import React from "react"
import Link from "next/link"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { PlanInfo } from "@/lib/types/organization/planInfo"
import { UserLicense } from "@/lib/server/organization/getLicense"
import styles from "../ui-chunk3.module.css"

interface SidebarBillingProps {
  orgId: string
  isSelfHosted: boolean
  plan: PlanInfo
  license: UserLicense | null
  onOpenLicenseModal: () => void
  onDeactivateLicense: () => void
  isDeactivating: boolean
  onOpenPortal: () => void
}

export const SidebarBilling = ({
  orgId,
  isSelfHosted,
  plan,
  onOpenPortal,
}: SidebarBillingProps) => {
  if (isSelfHosted) {
    return (
      <div className={styles.sidebarLicenseBox}>
        <div className={styles.sidebarLicenseHead}>
          <span>License</span>
          <Badge tone="info" size="sm">
            Ultimate
          </Badge>
        </div>
        <p className={styles.formSectionDesc}>
          Self-hosted instance with full access enabled.
        </p>
      </div>
    )
  }

  return (
    <div style={{ display: "grid", gap: 8 }}>
      {plan.plan === "FREE" && (
        <Link
          href={`/organization/${orgId}/dashboard/pricing`}
          className={`${styles.linkButton} ${styles.linkButtonPrimary}`}
          style={{ width: "100%", justifyContent: "center" }}
        >
          Upgrade plan
        </Link>
      )}

      {plan.type === "PURCHASE" &&
        plan.plan === "PRO" &&
        (plan.isAppSumo ? (
          <a
            href="https://appsumo.com/products/refearnapp"
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.linkButton} ${styles.linkButtonPrimary}`}
            style={{ width: "100%", justifyContent: "center" }}
          >
            Upgrade on AppSumo
          </a>
        ) : (
          <Link
            href={`/organization/${orgId}/dashboard/pricing`}
            className={`${styles.linkButton} ${styles.linkButtonPrimary}`}
            style={{ width: "100%", justifyContent: "center" }}
          >
            Get Ultimate
          </Link>
        ))}

      {(plan.type === "SUBSCRIPTION" || plan.type === "EXPIRED") &&
        (plan.plan === "PRO" || plan.plan === "ULTIMATE") && (
          <>
            {!plan.hasPendingPurchase && (
              <Button
                type="button"
                size="sm"
                style={{ width: "100%" }}
                onClick={onOpenPortal}
              >
                Manage subscription
              </Button>
            )}
            <Link
              href={`/organization/${orgId}/dashboard/pricing`}
              className={styles.linkButton}
              style={{ width: "100%", justifyContent: "center" }}
            >
              {plan.hasPendingPurchase ? "Purchase one-time" : "Change plan"}
            </Link>
          </>
        )}
    </div>
  )
}
