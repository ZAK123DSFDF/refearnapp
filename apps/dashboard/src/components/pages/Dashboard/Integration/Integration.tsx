"use client"

import React from "react"
import { Button } from "@/components/arc/button/button"

export default function ConnectStripeButton() {
  const handleConnect = () => {
    // Redirect the organization to your backend route, which will redirect to Stripe
    window.location.href = "/api/stripe/connect"
  }

  return (
    <Button type="button" onClick={handleConnect}>
      Connect Stripe Account
    </Button>
  )
}
