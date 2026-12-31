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
import EmbedCheckout from "@/components/pages/Dashboard/Integration/Paddle/EmbedCheckout"
import { OwnerOnlyIntegrationNotice } from "@/components/pages/Dashboard/Integration/OwnerOnlyIntegrationNotice"
import { PADDLE_REQUIRED_PERMISSIONS } from "@/util/integration/paddle/constants"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"

const apiKeySchema = z.object({
  apiKey: z.string().min(1, "API key cannot be empty"),
})
type ApiKeySchema = z.infer<typeof apiKeySchema>

export default function PaddleIntegration({
  orgId,
  isTeam = false,
}: {
  orgId: string
  isTeam?: boolean
}) {
  const queryClient = useQueryClient()
  const { showCustomToast } = useCustomToast()

  const form = useForm<ApiKeySchema>({
    resolver: zodResolver(apiKeySchema),
    defaultValues: { apiKey: "" },
  })

  const { data, isPending } = useQuery({
    queryKey: ["paddleStatus", orgId],
    enabled: !isTeam,
    queryFn: async () => {
      const res = await fetch("/api/paddle/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId }),
      })
      const data = (await res.json().catch(() => ({}))) as any
      if (!res.ok) {
        showCustomToast({
          type: "error",
          title: "Failed to load Paddle status",
          description:
            data.toast || "Something went wrong while checking Paddle status.",
          affiliate: false,
        })
      }
      return data
    },
  })

  const connectMutation = useAppMutation<AppResponse, string>(
    async (apiKey) => {
      const res = await fetch("/api/paddle/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, apiKey }),
      })
      const data = (await res.json().catch(() => ({}))) as any
      if (!res.ok) {
        return {
          ok: false,
          toast: data.toast || data.error || "Failed to connect Paddle.",
        }
      }
      return {
        ok: true,
        toast: data.toast || "Your Paddle account has been connected.",
      }
    },
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          form.reset()
          queryClient.invalidateQueries({ queryKey: ["paddleStatus", orgId] })
        }
      },
    }
  )

  const disconnectMutation = useAppMutation<AppResponse, void>(
    async () => {
      const res = await fetch("/api/paddle/disconnect", {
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
            "Something went wrong while disconnecting Paddle.",
        }
      }
      return {
        ok: true,
        toast: data.toast || "Your Paddle account has been disconnected.",
      }
    },
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          queryClient.invalidateQueries({ queryKey: ["paddleStatus", orgId] })
        }
      },
    }
  )

  const onSubmit = (values: ApiKeySchema) =>
    connectMutation.mutate(values.apiKey.trim())

  if (!isTeam && isPending) {
    return <Skeleton lines={4} label="Loading status" />
  }

  return (
    <div style={{ display: "grid", gap: "var(--space-5)" }}>
      <h2 className={orgStyles.cardTitle}>Paddle integration</h2>
      <Tabs defaultValue="connect" className="w-full">
        <TabsList>
          <TabsTrigger value="connect">Connect</TabsTrigger>
          <TabsTrigger value="disconnect">Disconnect</TabsTrigger>
          <TabsTrigger value="embedScript">Embed script</TabsTrigger>
          <TabsTrigger value="track-signup">Track signup</TabsTrigger>
          <TabsTrigger value="embedCheckout">Embed checkout</TabsTrigger>
        </TabsList>

        <TabsContent value="connect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice provider="Paddle" action="connect" />
          ) : (
            <section className={orgStyles.card}>
              <h3 className={orgStyles.cardTitle}>
                Connect your Paddle account
              </h3>

              {data?.connected ? (
                <div style={{ display: "grid", gap: "var(--space-3)" }}>
                  <Alert tone="success" title="Connected">
                    Your Paddle account is connected.
                  </Alert>

                  {data.legacy && (
                    <InfoCard title="Legacy webhook connection" variant="info">
                      Connected using a manual webhook secret. Disconnect and
                      reconnect with a Paddle API key to enable automatic
                      discount syncing and webhook health checks.
                    </InfoCard>
                  )}

                  {data.webhookEnabled === false && (
                    <InfoCard
                      title="Webhook disabled in Paddle"
                      variant="warning"
                    >
                      Your Paddle notification destination is currently
                      inactive, so new sales are not being tracked. Re-enable it
                      in Paddle under{" "}
                      <strong>Developer Tools → Notifications</strong>.
                    </InfoCard>
                  )}

                  {data.tokenValid === false && (
                    <InfoCard title="API key no longer works" variant="warning">
                      The saved API key was revoked or has expired. Disconnect
                      and connect again with a new key.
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
                      Log in to Paddle, click your <strong>profile</strong>, then
                      go to{" "}
                      <strong>
                        Settings → Developer Tools → Authentication
                      </strong>
                      .
                    </li>
                    <li>
                      Click <strong>New API key</strong> and name it{" "}
                      <code>RefearnApp</code>.
                    </li>
                    <li>
                      Grant these permissions:
                      <div
                        style={{
                          marginTop: 8,
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 6,
                        }}
                      >
                        {PADDLE_REQUIRED_PERMISSIONS.map((p) => (
                          <code
                            key={p}
                            style={{
                              background: "var(--surface-muted)",
                              padding: "2px 6px",
                              borderRadius: 6,
                              fontSize: "var(--text-xs)",
                            }}
                          >
                            {p}
                          </code>
                        ))}
                      </div>
                    </li>
                    <li>
                      Create the key, copy it, and paste it below. It is only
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
                    We use the key to import your existing discounts and create
                    a webhook destination automatically. The key is stored
                    encrypted. You don&apos;t need to set up anything else in
                    Paddle.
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
                    name="apiKey"
                    label="Paddle API key"
                    placeholder="pdl_live_apikey_..."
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
                          : "Connect Paddle"}
                    </Button>
                  </div>
                </form>
              </Form>
            </section>
          )}
        </TabsContent>

        <TabsContent value="disconnect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice provider="Paddle" action="disconnect" />
          ) : (
            <section className={orgStyles.card}>
              <h3 className={orgStyles.cardTitle}>
                Disconnect Paddle account
              </h3>
              <p style={{ margin: 0, color: "var(--text-secondary)" }}>
                This removes the webhook destination we created in your Paddle
                account and deletes your stored API key.
              </p>
              <p
                style={{
                  margin: 0,
                  fontSize: "var(--text-sm)",
                  color: "var(--text-secondary)",
                }}
              >
                For extra safety you can also revoke the key in click your{" "}
                <strong>profile</strong>, then go to{" "}
                <strong>Settings → Developer Tools → Authentication</strong>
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
                    : "Disconnect Paddle"}
                </Button>
              </div>
            </section>
          )}
        </TabsContent>

        <TabsContent value="embedScript">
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

        <TabsContent value="embedCheckout">
          <EmbedCheckout />
        </TabsContent>
      </Tabs>
    </div>
  )
}
