"use client"

import React from "react"
import { Lock } from "lucide-react"
import { Card } from "@/components/ui/card"
import { InfoCard } from "@/components/ui-custom/InfoCard"

interface OwnerOnlyIntegrationNoticeProps {
  provider: "Stripe" | "Paddle" | "Polar"
  action?: "connect" | "disconnect"
}

export function OwnerOnlyIntegrationNotice({
  provider,
  action,
}: OwnerOnlyIntegrationNoticeProps) {
  const verb = action ?? "connect or disconnect"

  return (
    <Card className="p-6">
      <InfoCard
        title="Owner Access Required"
        variant="info"
        icon={<Lock size={18} />}
      >
        Only the organization owner can {verb} <strong>{provider}</strong>. You
        can still view the tracking script, signup tracking, and checkout setup
        instructions in the other tabs.
      </InfoCard>
    </Card>
  )
}
