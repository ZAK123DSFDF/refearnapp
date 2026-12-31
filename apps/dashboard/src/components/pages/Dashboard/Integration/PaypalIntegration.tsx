"use client"

import React from "react"
import Link from "next/link"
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
import { useAppMutation } from "@/hooks/useAppMutation"
import { OwnerOnlyIntegrationNotice } from "@/components/pages/Dashboard/Integration/OwnerOnlyIntegrationNotice"
import {
  connectPaypalApiKey,
  disconnectPaypalApiKey,
  getPaypalAccountStatus,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/paypalActions"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

const paypalSchema = z.object({
  clientId: z.string().min(1, "Client ID is required"),
  clientSecret: z.string().min(1, "Client Secret is required"),
})
type PaypalSchema = z.infer<typeof paypalSchema>

export default function PaypalIntegration({
  orgId,
  isTeam = false,
}: {
  orgId: string
  isTeam?: boolean
}) {
  const queryClient = useQueryClient()

  const form = useForm<PaypalSchema>({
    resolver: zodResolver(paypalSchema),
    defaultValues: {
      clientId: "",
      clientSecret: "",
    },
  })

  const { data, isPending, error } = useQuery({
    queryKey: ["paypal-status", orgId],
    enabled: !isTeam && Boolean(orgId),
    queryFn: async () => {
      const res = await getPaypalAccountStatus(orgId)
      if (!res.ok) {
        throw new Error(
          res.toast || res.error || "Failed to load PayPal status"
        )
      }
      return res.data
    },
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["paypal-status", orgId] })
  }

  const connectMutation = useAppMutation(
    (payload: PaypalSchema) =>
      connectPaypalApiKey(orgId, {
        ...payload,
        environment:
          process.env.NODE_ENV === "production" ? "production" : "sandbox",
      }),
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
    () => disconnectPaypalApiKey(orgId),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) invalidate()
      },
    }
  )

  const onSubmit = (values: PaypalSchema) =>
    connectMutation.mutate({
      clientId: values.clientId.trim(),
      clientSecret: values.clientSecret.trim(),
    })

  if (!isTeam && isPending) {
    return <Skeleton lines={4} label="Loading status" />
  }

  const connected = data?.connected === true

  return (
    <div style={{ display: "grid", gap: "var(--space-5)" }}>
      <h2 className={orgStyles.cardTitle}>PayPal payouts integration</h2>

      <Tabs defaultValue="connect" className="w-full">
        <TabsList>
          <TabsTrigger value="connect">Connect</TabsTrigger>
          <TabsTrigger value="disconnect">Disconnect</TabsTrigger>
        </TabsList>

        <TabsContent value="connect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice
              provider="PayPal"
              action="connect"
              note="Contact the organization owner to manage payout API credentials."
            />
          ) : (
            <section className={orgStyles.card}>
              <h3 className={orgStyles.cardTitle}>
                Connect your PayPal Payouts API
              </h3>

              {error && (
                <Alert tone="danger" title="Could not load PayPal status">
                  {(error as Error).message}
                </Alert>
              )}

              {connected ? (
                <div style={{ display: "grid", gap: "var(--space-3)" }}>
                  <Alert tone="success" title="Connected">
                    Your PayPal account is connected.
                  </Alert>

                  {data.webhookConnected ? (
                    <InfoCard title="Webhook connected" variant="success">
                      Real-time payout verification is active.
                    </InfoCard>
                  ) : (
                    <InfoCard title="Webhook not registered" variant="warning">
                      Ensure <code>WEBHOOK_BASE_URL</code> uses HTTPS and your
                      PayPal REST app has <strong>Payouts</strong> enabled.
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
                    Enable monthly automatic payouts in{" "}
                    <Link
                      href={`/organization/${orgId}/dashboard/settings#payout-automation`}
                      className={styles.inlineLink}
                    >
                      Settings
                    </Link>
                    , or send manual payouts from{" "}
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
                <p
                  style={{
                    margin: 0,
                    fontSize: "var(--text-sm)",
                    color: "var(--text-secondary)",
                  }}
                >
                  Create a REST app at <em>developer.paypal.com</em> with{" "}
                  <strong>Payouts</strong> enabled, then paste your Client ID
                  and Secret below. Payouts pull from your PayPal balance.
                </p>
              )}

              <Form {...form}>
                <form
                  onSubmit={form.handleSubmit(onSubmit)}
                  style={{ display: "grid", gap: "var(--space-4)" }}
                >
                  <div className={styles.twoCol}>
                    <InputField
                      control={form.control}
                      name="clientId"
                      label="PayPal Client ID"
                      placeholder="Enter Client ID"
                      type="text"
                      icon={KeyRound}
                      disabled={connected}
                      affiliate={false}
                    />
                    <InputField
                      control={form.control}
                      name="clientSecret"
                      label="PayPal Client Secret"
                      placeholder="Enter Client Secret"
                      type="password"
                      icon={KeyRound}
                      disabled={connected}
                      affiliate={false}
                    />
                  </div>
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
                          : "Connect PayPal"}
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
              provider="PayPal"
              action="disconnect"
              note="Contact the organization owner to manage payout API credentials."
            />
          ) : (
            <section className={orgStyles.card}>
              <h3 className={orgStyles.cardTitle}>
                Disconnect PayPal account
              </h3>
              <p style={{ margin: 0, color: "var(--text-secondary)" }}>
                This removes the webhook registered in your PayPal account and
                deletes your stored credentials. Automatic payouts will stop.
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
                    : "Disconnect PayPal"}
                </Button>
              </div>
            </section>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
