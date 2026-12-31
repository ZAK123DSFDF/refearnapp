"use client"

import React from "react"
import { InfoCard } from "@/components/ui-custom/InfoCard"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"

interface OwnerOnlyIntegrationNoticeProps {
  provider: "Stripe" | "Paddle" | "Polar" | "Tremendous" | "PayPal"
  action?: "connect" | "disconnect"
  note?: string
}

export function OwnerOnlyIntegrationNotice({
  provider,
  action,
  note = "You can still view the tracking script, signup tracking, and checkout setup instructions in the other tabs.",
}: OwnerOnlyIntegrationNoticeProps) {
  const verb = action ?? "connect or disconnect"

  return (
    <section className={orgStyles.card}>
      <InfoCard title="Owner access required" variant="info">
        Only the organization owner can {verb} <strong>{provider}</strong>.
        {note ? ` ${note}` : ""}
      </InfoCard>
    </section>
  )
}
