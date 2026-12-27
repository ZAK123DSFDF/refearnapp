"use client"

import React from "react"
import { Lock } from "lucide-react"
import { Card } from "@/components/ui/card"
import { InfoCard } from "@/components/ui-custom/InfoCard"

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
    <Card className="p-6">
      <InfoCard
        title="Owner Access Required"
        variant="info"
        icon={<Lock size={18} />}
      >
        Only the organization owner can {verb} <strong>{provider}</strong>.
        {note ? ` ${note}` : ""}
      </InfoCard>
    </Card>
  )
}
