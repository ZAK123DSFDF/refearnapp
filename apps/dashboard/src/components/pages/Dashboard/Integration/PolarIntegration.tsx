"use client"

import React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { KeyRound } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs"
import { Button } from "@/components/arc/button/button"
import { Alert } from "@/components/arc/alert/alert"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { Form } from "@/components/ui/form"
import { InputField } from "@/components/Auth/FormFields"
import { InfoCard } from "@/components/ui-custom/InfoCard"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { AppResponse, useAppMutation } from "@/hooks/useAppMutation"
import FrameworkInstructions from "@/components/pages/Dashboard/Integration/FrameworkInstructions"
import SignupTrackingInstructions from "@/components/pages/Dashboard/Integration/SignupTrackingInstructions"
import EmbedPolarCheckout from "@/components/pages/Dashboard/Integration/Polar/EmbedPolarCheckout"
import { OwnerOnlyIntegrationNotice } from "@/components/pages/Dashboard/Integration/OwnerOnlyIntegrationNotice"
import { POLAR_REQUIRED_SCOPES } from "@/util/integration/polar/constants"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"

const tokenSchema = z.object({
  accessToken: z.string().min(1, "Access token cannot be empty"),
})
type TokenSchema = z.infer<typeof tokenSchema>

export default function PolarIntegration({
  orgId,
  isTeam = false,
}: {
  orgId: string
  isTeam?: boolean
}) {
  const queryClient = useQueryClient()
  const { showCustomToast } = useCustomToast()

  const form = useForm<TokenSchema>({
    resolver: zodResolver(tokenSchema),
    defaultValues: { accessToken: "" },
  })

  const { data, isPending } = useQuery({
    queryKey: ["polarStatus", orgId],
    enabled: !isTeam,
    queryFn: async () => {
      const res = await fetch("/api/polar/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId }),
      })
      const data = (await res.json().catch(() => ({}))) as any
      if (!res.ok) {
        showCustomToast({
          type: "error",
          title: "Failed to load Polar status",
          description:
            data.toast || "Something went wrong while checking Polar status.",
          affiliate: false,
        })
      }
      return data
    },
  })

  const connectMutation = useAppMutation<AppResponse, string>(
    async (accessToken) => {
      const res = await fetch("/api/polar/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, accessToken }),
      })
      const data = (await res.json().catch(() => ({}))) as any
      if (!res.ok) {
        return {
          ok: false,
          toast: data.toast || data.error || "Failed to connect Polar.",
        }
      }
      return {
        ok: true,
        toast: data.toast || "Your Polar account has been connected.",
      }
    },
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          form.reset()
          queryClient.invalidateQueries({ queryKey: ["polarStatus", orgId] })
        }
      },
    }
  )

  const disconnectMutation = useAppMutation<AppResponse, void>(
    async () => {
      const res = await fetch("/api/polar/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId }),
      })
      const data = (await res.json().catch(() => ({}))) as any
      if (!res.ok) {
        return {
          ok: false,
          toast:
            data.toast ||
            data.error ||
            "Something went wrong while disconnecting Polar.",
        }
      }
      return {
        ok: true,
        toast: data.toast || "Your Polar account has been disconnected.",
      }
    },
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          queryClient.invalidateQueries({ queryKey: ["polarStatus", orgId] })
        }
      },
    }
  )

  const onSubmit = (values: TokenSchema) =>
    connectMutation.mutate(values.accessToken.trim())

  if (!isTeam && isPending) {
    return <Skeleton lines={4} label="Loading status" />
  }

  return (
    <div style={{ display: "grid", gap: "var(--space-5)" }}>
      <h2 className={orgStyles.cardTitle}>Polar integration</h2>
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
            <OwnerOnlyIntegrationNotice provider="Polar" action="connect" />
          ) : (
            <section className={orgStyles.card}>
              <h3 className={orgStyles.cardTitle}>
                Connect your Polar account
              </h3>

              {data?.connected ? (
                <div style={{ display: "grid", gap: "var(--space-3)" }}>
                  <Alert tone="success" title="Connected">
                    Your Polar account is connected.
                  </Alert>

                  {data.webhookEnabled === false && (
                    <InfoCard title="Webhook disabled by Polar" variant="warning">
                      Polar turned off our webhook after repeated failed
                      deliveries, so new sales are not being tracked. Re-enable
                      the endpoint in Polar under{" "}
                      <strong>Settings → Webhooks</strong>.
                    </InfoCard>
                  )}

                  {data.tokenValid === false && (
                    <InfoCard
                      title="Access token no longer works"
                      variant="warning"
                    >
                      The saved token was revoked or has expired. Disconnect and
                      connect again with a new token.
                    </InfoCard>
                  )}
                </div>
              ) : (
                <>
                  <ol
                    style={{
                      margin: 0,
                      paddingLeft: 20,
                      display: "grid",
                      gap: "var(--space-2)",
                      fontSize: "var(--text-sm)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <li>
                      Log in to Polar and open your organization&apos;s{" "}
                      <strong>Settings → Access Tokens</strong>.
                    </li>
                    <li>
                      Click <strong>New Token</strong> and give it a name such as{" "}
                      <code>RefearnApp</code>.
                    </li>
                    <li>
                      Select these scopes:
                      <div
                        style={{
                          marginTop: 8,
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 6,
                        }}
                      >
                        {POLAR_REQUIRED_SCOPES.map((s) => (
                          <code
                            key={s}
                            style={{
                              background: "var(--surface-muted)",
                              padding: "2px 6px",
                              borderRadius: 6,
                              fontSize: "var(--text-xs)",
                            }}
                          >
                            {s}
                          </code>
                        ))}
                      </div>
                    </li>
                    <li>
                      Create the token, copy it, and paste it below. It is only
                      shown once.
                    </li>
                  </ol>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "var(--text-sm)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    We use the token to read your orders, subscriptions and
                    discounts, and to create a webhook endpoint automatically.
                    The token is stored encrypted. You don&apos;t need to set up
                    anything else in Polar.
                  </p>
                </>
              )}

              <Form {...form}>
                <form
                  onSubmit={form.handleSubmit(onSubmit)}
                  style={{ display: "grid", gap: "var(--space-4)" }}
                >
                  <InputField
                    control={form.control}
                    name="accessToken"
                    label="Polar access token"
                    placeholder="polar_oat_..."
                    type="password"
                    icon={KeyRound}
                    disabled={!!data?.connected}
                    affiliate={false}
                  />
                  <div>
                    <Button
                      type="submit"
                      variant="primary"
                      loading={connectMutation.isPending}
                      disabled={!!data?.connected || connectMutation.isPending}
                    >
                      {connectMutation.isPending
                        ? "Connecting"
                        : data?.connected
                          ? "Already connected"
                          : "Connect Polar"}
                    </Button>
                  </div>
                </form>
              </Form>
            </section>
          )}
        </TabsContent>

        <TabsContent value="disconnect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice provider="Polar" action="disconnect" />
          ) : (
            <section className={orgStyles.card}>
              <h3 className={orgStyles.cardTitle}>
                Disconnect Polar account
              </h3>
              <p style={{ margin: 0, color: "var(--text-secondary)" }}>
                This removes the webhook endpoint we created in your Polar
                organization and deletes your stored access token.
              </p>
              <p
                style={{
                  margin: 0,
                  fontSize: "var(--text-sm)",
                  color: "var(--text-secondary)",
                }}
              >
                For extra safety you can also revoke the token in{" "}
                <strong>Settings → Access Tokens</strong> inside Polar.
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
                    : "Disconnect Polar"}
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
          <EmbedPolarCheckout />
        </TabsContent>
      </Tabs>
    </div>
  )
}
