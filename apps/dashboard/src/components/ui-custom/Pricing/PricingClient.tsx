"use client"

import React, { useState } from "react"
import { Badge } from "@/components/arc/badge/badge"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import type { PlanInfo } from "@/lib/types/organization/planInfo"
import { featuresList } from "@/util/FeatureList"
import { SubscriptionSection } from "@/components/ui-custom/Pricing/SubscriptionSection"
import { PricingGrid } from "@/components/ui-custom/Pricing/PricingGrid"
import { UserLicense } from "@/lib/server/organization/getLicense"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

export type BillingType = "SUBSCRIPTION" | "PURCHASE"
export type SubscriptionCycle = "MONTHLY" | "YEARLY"
type PricingClientProps = {
  dashboard?: boolean
  plan?: PlanInfo | null
  license?: UserLicense | null
  showSubscription?: boolean
  showPurchase?: boolean
}

export default function PricingClient({
  dashboard = false,
  plan,
  license,
  showSubscription = true,
  showPurchase = true,
}: PricingClientProps) {
  const [activeTab, setActiveTab] = useState<BillingType>("PURCHASE")
  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"
  const [subscriptionCycle, setSubscriptionCycle] =
    useState<SubscriptionCycle>("MONTHLY")

  const getButtonText = (
    targetPlan: PlanInfo["plan"],
    billingType: BillingType
  ) => {
    if (!plan) return "Select plan"
    const currentPlan = plan.plan
    const currentType = plan.type

    if (isSelfHosted) {
      if (!license) return "Select plan"
      const isCurrentActive =
        ((targetPlan === "PRO" && license.isPro) ||
          (targetPlan === "ULTIMATE" && license.isUltimate)) &&
        license.isActive

      if (isCurrentActive) return "Current license"
      if (!license.isActive) {
        return targetPlan === "PRO" ? "Renew Pro" : "Renew Ultimate"
      }
      if (targetPlan === "ULTIMATE" && license.isPro) {
        return "Upgrade to Ultimate"
      }
      return targetPlan === "PRO" ? "Get Pro license" : "Get Ultimate license"
    }

    if (currentType === "EXPIRED") {
      if (billingType === "SUBSCRIPTION") {
        if (targetPlan === "PRO") return "Upgrade to Pro"
        if (targetPlan === "ULTIMATE") return "Upgrade to Ultimate"
        return "Upgrade plan"
      }
      if (billingType === "PURCHASE") {
        if (targetPlan === "PRO") return "Buy Pro bundle"
        if (targetPlan === "ULTIMATE") return "Buy Ultimate bundle"
      }
    }

    if (currentType === "FREE" || currentPlan === "FREE") {
      if (billingType === "SUBSCRIPTION") {
        if (targetPlan === "PRO") return "Upgrade to Pro"
        if (targetPlan === "ULTIMATE") return "Upgrade to Ultimate"
      }
      if (billingType === "PURCHASE") {
        if (targetPlan === "PRO") return "Buy Pro bundle"
        if (targetPlan === "ULTIMATE") return "Buy Ultimate bundle"
      }
    }

    if (
      currentPlan === targetPlan &&
      ((currentType === "SUBSCRIPTION" && billingType === "SUBSCRIPTION") ||
        (currentType === "PURCHASE" && billingType === "PURCHASE"))
    ) {
      if (plan.cycle !== subscriptionCycle) {
        return `Upgrade to ${currentPlan === "PRO" ? "Pro" : "Ultimate"}`
      }
      return "Current plan"
    }

    if (billingType === "SUBSCRIPTION") {
      if (currentType === "PURCHASE") return "Switch to subscription"
      if (targetPlan === "PRO" && currentPlan === "FREE") {
        return "Upgrade to Pro"
      }
      if (targetPlan === "ULTIMATE" && currentPlan !== "ULTIMATE") {
        return "Upgrade to Ultimate"
      }
      if (currentPlan === "ULTIMATE" && targetPlan === "PRO") {
        return plan.cycle === subscriptionCycle
          ? "Switch to Pro"
          : "Upgrade to Pro"
      }
      return "Upgrade plan"
    }

    if (billingType === "PURCHASE") {
      if (
        (plan.hasPendingPurchase &&
          plan.pendingPurchaseTier === "PRO" &&
          targetPlan === "ULTIMATE") ||
        (currentType === "PURCHASE" &&
          currentPlan === "PRO" &&
          targetPlan === "ULTIMATE")
      ) {
        return "Upgrade to Ultimate ($100)"
      }
      if (targetPlan === "PRO" && currentPlan !== "PRO") {
        return "Buy Pro bundle"
      }
      if (targetPlan === "ULTIMATE" && currentPlan !== "ULTIMATE") {
        return "Buy Ultimate bundle"
      }
    }

    return "Upgrade plan"
  }

  const showBothTabs = showSubscription && showPurchase

  return (
    <div className={styles.pricingPage}>
      <header className={styles.pricingHeader}>
        <h1 className={styles.pricingTitle}>Choose your plan</h1>

        {showBothTabs && (
          <div className={styles.pricingControls}>
            <SegmentedControl
              label="Billing type"
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as BillingType)}
              options={[
                {
                  value: "PURCHASE",
                  label: "One-time",
                  accessory: (
                    <Badge tone="info" size="sm">
                      Limited offer
                    </Badge>
                  ),
                },
                { value: "SUBSCRIPTION", label: "Subscription" },
              ]}
            />
          </div>
        )}
      </header>

      {showBothTabs ? (
        activeTab === "PURCHASE" ? (
          <PricingGrid
            billingType="PURCHASE"
            dashboard={dashboard}
            plan={plan}
            license={license}
            featuresList={featuresList}
            getButtonText={(p) => getButtonText(p, "PURCHASE")}
          />
        ) : (
          <SubscriptionSection
            dashboard={dashboard}
            plan={plan}
            featuresList={featuresList}
            getButtonText={(p) => getButtonText(p, "SUBSCRIPTION")}
            subscriptionCycle={subscriptionCycle}
            setSubscriptionCycle={setSubscriptionCycle}
          />
        )
      ) : showSubscription ? (
        <SubscriptionSection
          dashboard={dashboard}
          plan={plan}
          featuresList={featuresList}
          getButtonText={(p) => getButtonText(p, "SUBSCRIPTION")}
          subscriptionCycle={subscriptionCycle}
          setSubscriptionCycle={setSubscriptionCycle}
        />
      ) : (
        <PricingGrid
          billingType="PURCHASE"
          dashboard={dashboard}
          plan={plan}
          license={license}
          featuresList={featuresList}
          getButtonText={(p) => getButtonText(p, "PURCHASE")}
        />
      )}
    </div>
  )
}
