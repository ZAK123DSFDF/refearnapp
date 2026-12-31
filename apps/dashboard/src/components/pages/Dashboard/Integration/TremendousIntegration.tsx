"use client"

import React from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { KeyRound } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { Alert } from "@/components/arc/alert/alert"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { Form } from "@/components/ui/form"
import { InputField } from "@/components/Auth/FormFields"
import { InfoCard } from "@/components/ui-custom/InfoCard"
import { useAppMutation } from "@/hooks/useAppMutation"
import { OwnerOnlyIntegrationNotice } from "@/components/pages/Dashboard/Integration/OwnerOnlyIntegrationNotice"
import {
  connectTremendousApiKey,
  disconnectTremendousApiKey,
  getTremendousAccountStatus,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/tremendousActions"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

const apiKeySchema = z.object({
  apiKey: z.string().min(1, "API key cannot be empty"),
})
type ApiKeySchema = z.infer<typeof apiKeySchema>

export default function TremendousIntegration({
  orgId,
  isTeam = false,
}: {
  orgId: string
  isTeam?: boolean
}) {
  const queryClient = useQueryClient()

  const form = useForm<ApiKeySchema>({
    resolver: zodResolver(apiKeySchema),
    defaultValues: { apiKey: "" },
  })

  const { data, isPending, error } = useQuery({
    queryKey: ["tremendous-status", orgId],
    enabled: !isTeam && Boolean(orgId),
    queryFn: async () => {
      const res = await getTremendousAccountStatus(orgId)
      if (!res.ok) {
        throw new Error(
          res.toast || res.error || "Failed to load Tremendous status"
        )
      }
      return res.data
    },
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["tremendous-status", orgId] })
  }

  const connectMutation = useAppMutation(
    (apiKey: string) => connectTremendousApiKey(orgId, apiKey),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          form.reset()
          invalidate()
        }
      },
    }
  )

  const disconnectMutation = useAppMutation(
    () => disconnectTremendousApiKey(orgId),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) invalidate()
      },
    }
  )

  const onSubmit = (values: ApiKeySchema) =>
    connectMutation.mutate(values.apiKey.trim())

  if (!isTeam && isPending) {
    return <Skeleton lines={4} label="Loading status" />
  }

  const connected = data?.connected === true

  return (
    <div style={{ display: "grid", gap: "var(--space-5)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <h2 className={orgStyles.cardTitle}>Tremendous integration</h2>
        {connected && data?.environment && (
          <Badge
            tone={data.environment === "production" ? "warning" : "success"}
            size="sm"
          >
            {data.environment}
          </Badge>
        )}
      </div>

      <Tabs defaultValue="connect" className="w-full">
        <TabsList>
          <TabsTrigger value="connect">Connect</TabsTrigger>
          <TabsTrigger value="disconnect">Disconnect</TabsTrigger>
        </TabsList>

        <TabsContent value="connect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice
              provider="Tremendous"
              action="connect"
              note="Contact the organization owner to manage payout API credentials."
            />
          ) : (
            <section className={orgStyles.card}>
              <h3 className={orgStyles.cardTitle}>
                Connect your Tremendous account
              </h3>

              {error && (
                <Alert tone="danger" title="Could not load Tremendous status">
                  {(error as Error).message}
                </Alert>
              )}

              {connected ? (
                <div style={{ display: "grid", gap: "var(--space-3)" }}>
                  <Alert tone="success" title="Connected">
                    Your Tremendous account is connected.
                  </Alert>

                  {data.webhookConnected ? (
                    <InfoCard title="Webhook connected" variant="success">
                      Real-time payout verification is active.
                    </InfoCard>
                  ) : (
                    <InfoCard title="Webhook not registered" variant="warning">
                      Ensure <code>WEBHOOK_BASE_URL</code> uses HTTPS and no
                      other webhook exists in your Tremendous account.
                    </InfoCard>
                  )}

                  {data.lastPayoutError && (
                    <Alert tone="danger" title="Last payout error">
                      {data.lastPayoutError}
                    </Alert>
                  )}

                  <p
                    style={{
                      margin: 0,
                      fontSize: "var(--text-sm)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Choose your campaign and enable monthly automatic payouts in{" "}
                    <Link
                      href={`/organization/${orgId}/dashboard/settings`}
                      className={styles.inlineLink}
                    >
                      Settings
                    </Link>
                    . You can trigger manual payouts from{" "}
                    <Link
                      href={`/organization/${orgId}/dashboard/payout`}
                      className={styles.inlineLink}
                    >
                      Payouts
                    </Link>
                    .
                  </p>
                </div>
              ) : (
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
                    Open Tremendous and go to{" "}
                    <strong>Team settings → Developers</strong>.
                  </li>
                  <li>
                    Create a <strong>Read &amp; Write</strong> API key and
                    select <strong>Allow from any IP address</strong>.
                  </li>
                  <li>
                    Paste the key below. Keys starting with{" "}
                    <code
                      style={{
                        background: "var(--surface-muted)",
                        padding: "1px 6px",
                        borderRadius: 6,
                        fontSize: "var(--text-xs)",
                      }}
                    >
                      TEST_
                    </code>{" "}
                    automatically use Sandbox.
                  </li>
                </ol>
              )}

              <Form {...form}>
                <form
                  onSubmit={form.handleSubmit(onSubmit)}
                  style={{ display: "grid", gap: "var(--space-4)" }}
                >
                  <InputField
                    control={form.control}
                    name="apiKey"
                    label="Tremendous API key"
                    placeholder="TEST_... or PROD_..."
                    type="password"
                    icon={KeyRound}
                    disabled={connected}
                    affiliate={false}
                  />
                  <div>
                    <Button
                      type="submit"
                      variant="primary"
                      loading={connectMutation.isPending}
                      disabled={connected || connectMutation.isPending}
                    >
                      {connectMutation.isPending
                        ? "Connecting"
                        : connected
                          ? "Already connected"
                          : "Connect Tremendous"}
                    </Button>
                  </div>
                </form>
              </Form>
            </section>
          )}
        </TabsContent>

        <TabsContent value="disconnect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice
              provider="Tremendous"
              action="disconnect"
              note="Contact the organization owner to manage payout API credentials."
            />
          ) : (
            <section className={orgStyles.card}>
              <h3 className={orgStyles.cardTitle}>
                Disconnect Tremendous account
              </h3>
              <p style={{ margin: 0, color: "var(--text-secondary)" }}>
                This removes the webhook registered in your Tremendous account
                and deletes your stored API key. Automatic payouts will stop.
              </p>
              <div>
                <Button
                  type="button"
                  variant="danger"
                  loading={disconnectMutation.isPending}
                  onClick={() => disconnectMutation.mutate()}
                  disabled={!connected || disconnectMutation.isPending}
                >
                  {disconnectMutation.isPending
                    ? "Disconnecting"
                    : "Disconnect Tremendous"}
                </Button>
              </div>
            </section>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
