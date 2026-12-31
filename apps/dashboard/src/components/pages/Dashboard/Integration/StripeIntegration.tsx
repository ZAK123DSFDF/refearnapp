"use client"

import React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs"
import { Button } from "@/components/arc/button/button"
import { Alert } from "@/components/arc/alert/alert"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import FrameworkInstructions from "@/components/pages/Dashboard/Integration/FrameworkInstructions"
import EmbedStripeCheckout from "@/components/pages/Dashboard/Integration/Stripe/EmbedStripeCheckout"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { AppResponse, useAppMutation } from "@/hooks/useAppMutation"
import SignupTrackingInstructions from "@/components/pages/Dashboard/Integration/SignupTrackingInstructions"
import { OwnerOnlyIntegrationNotice } from "@/components/pages/Dashboard/Integration/OwnerOnlyIntegrationNotice"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"

export default function StripeIntegration({
  orgId,
  isTeam = false,
}: {
  orgId: string
  isTeam?: boolean
}) {
  const queryClient = useQueryClient()
  const { showCustomToast } = useCustomToast()

  const { data, isPending } = useQuery({
    queryKey: ["stripeStatus", orgId],
    enabled: !isTeam,
    queryFn: async () => {
      const res = await fetch("/api/stripe/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId }),
      })
      const data = (await res.json().catch(() => ({}))) as any
      if (!res.ok) {
        showCustomToast({
          type: "error",
          title: "Failed to load Stripe status",
          description: "Something went wrong while checking Stripe status.",
          affiliate: false,
        })
      }

      return data
    },
  })

  const connectMutation = useAppMutation<AppResponse, void>(
    async () => {
      const res = await fetch("/api/stripe/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId }),
      })

      const data = (await res.json()) as any
      if (!res.ok) {
        return {
          ok: false,
          toast: data.error || "Failed to connect Stripe.",
        }
      }

      return { ok: true, data }
    },
    {
      onSuccess: (res) => {
        if (res.ok && res.data?.url) {
          window.location.href = res.data.url
        }
      },
    }
  )

  const disconnectMutation = useAppMutation<AppResponse, void>(
    async () => {
      const res = await fetch("/api/stripe/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId }),
      })

      const data = (await res.json()) as any
      if (!res.ok) {
        return {
          ok: false,
          toast:
            data.error || "Something went wrong while disconnecting Stripe.",
        }
      }

      return {
        ok: true,
        message: "Disconnected Successfully",
        toast: "Your Stripe account has been disconnected.",
      }
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["stripeStatus", orgId] })
      },
    }
  )

  if (!isTeam && isPending) {
    return <Skeleton lines={4} label="Loading status" />
  }

  return (
    <div style={{ display: "grid", gap: "var(--space-5)" }}>
      <h2 className={orgStyles.cardTitle}>Stripe integration</h2>
      <Tabs defaultValue="connect" className="w-full">
        <TabsList>
          <TabsTrigger value="connect">Connect</TabsTrigger>
          <TabsTrigger value="disconnect">Disconnect</TabsTrigger>
          <TabsTrigger value="embed-script">Embed script</TabsTrigger>
          <TabsTrigger value="track-signup">Track signup</TabsTrigger>
          <TabsTrigger value="embed-checkout">Embed checkout</TabsTrigger>
        </TabsList>

        <TabsContent value="connect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice provider="Stripe" action="connect" />
          ) : (
            <section className={orgStyles.card}>
              <h3 className={orgStyles.cardTitle}>
                Connect your Stripe account
              </h3>
              {data?.connected ? (
                <Alert tone="success" title="Connected">
                  Connected as {data.email || "Unknown email"}.
                </Alert>
              ) : (
                <>
                  <p style={{ margin: 0, color: "var(--text-secondary)" }}>
                    Link your verified Stripe account to let us track your
                    payment events automatically.
                  </p>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "var(--text-sm)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <strong>Note:</strong> A Google Authenticator recovery code
                    will be generated during this setup. Please save it securely
                    for future account recovery.
                  </p>
                </>
              )}
              <div>
                <Button
                  type="button"
                  variant="primary"
                  loading={connectMutation.isPending}
                  onClick={() => connectMutation.mutate()}
                  disabled={data?.connected || connectMutation.isPending}
                >
                  {connectMutation.isPending
                    ? "Redirecting"
                    : data?.connected
                      ? "Already connected"
                      : "Connect Stripe"}
                </Button>
              </div>
            </section>
          )}
        </TabsContent>

        <TabsContent value="disconnect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice provider="Stripe" action="disconnect" />
          ) : (
            <section className={orgStyles.card}>
              <h3 className={orgStyles.cardTitle}>
                Disconnect Stripe account
              </h3>
              <p style={{ margin: 0, color: "var(--text-secondary)" }}>
                Click below to disconnect your Stripe account.
              </p>
              <div>
                <Button
                  type="button"
                  variant="danger"
                  loading={disconnectMutation.isPending}
                  onClick={() => disconnectMutation.mutate()}
                  disabled={!data?.connected || disconnectMutation.isPending}
                >
                  {disconnectMutation.isPending
                    ? "Disconnecting"
                    : "Disconnect Stripe"}
                </Button>
              </div>
            </section>
          )}
        </TabsContent>

        <TabsContent value="embed-script">
          <section className={orgStyles.card}>
            <h3 className={orgStyles.cardTitle}>
              Embed the tracking script
            </h3>
            <p style={{ margin: 0, color: "var(--text-secondary)" }}>
              After connecting, embed the following script for tracking.
            </p>
            <FrameworkInstructions />
          </section>
        </TabsContent>

        <TabsContent value="track-signup">
          <section className={orgStyles.card}>
            <SignupTrackingInstructions />
          </section>
        </TabsContent>

        <TabsContent value="embed-checkout">
          <EmbedStripeCheckout />
        </TabsContent>
      </Tabs>
    </div>
  )
}
