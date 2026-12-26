"use client"

import React from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { KeyRound, Loader2, Trash2 } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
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
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="animate-spin h-6 w-6 text-muted-foreground" />
      </div>
    )
  }

  const connected = data?.connected === true

  return (
    <div className="space-y-6">
      <h3 className="text-xl font-semibold">PayPal Payouts Integration</h3>

      <Tabs defaultValue="connect" className="w-full">
        <TabsList className="grid grid-cols-1 sm:grid-cols-2 w-full sm:w-fit h-auto gap-2 p-2">
          <TabsTrigger value="connect">Connect</TabsTrigger>
          <TabsTrigger value="disconnect">Disconnect</TabsTrigger>
        </TabsList>

        {/* CONNECT */}
        <TabsContent value="connect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice
              provider="PayPal"
              action="connect"
              note="Contact the organization owner to manage payout API credentials."
            />
          ) : (
            <Card className="p-6 space-y-5">
              <h4 className="text-lg font-semibold">
                Connect Your PayPal Payouts API
              </h4>

              {error && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {(error as Error).message}
                </div>
              )}

              {connected ? (
                <div className="space-y-3">
                  <p className="text-green-600 font-medium">✅ Connected</p>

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
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                      <strong>Last payout error:</strong> {data.lastPayoutError}
                    </div>
                  )}

                  <p className="text-sm text-muted-foreground">
                    Enable monthly automatic payouts in{" "}
                    <Link
                      href={`/organization/${orgId}/dashboard/settings#payout-automation`}
                      className="text-primary underline underline-offset-4"
                    >
                      Settings
                    </Link>
                    , or send manual payouts from{" "}
                    <Link
                      href={`/organization/${orgId}/dashboard/payout`}
                      className="text-primary underline underline-offset-4"
                    >
                      Payouts
                    </Link>
                    .
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Create a REST app at <em>developer.paypal.com</em> with{" "}
                  <strong>Payouts</strong> enabled, then paste your Client ID
                  and Secret below. Payouts pull from your PayPal balance.
                </p>
              )}

              <Form {...form}>
                <form
                  onSubmit={form.handleSubmit(onSubmit)}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={connected || connectMutation.isPending}
                  >
                    {connectMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Connecting...
                      </>
                    ) : connected ? (
                      "Already Connected"
                    ) : (
                      "Connect PayPal"
                    )}
                  </Button>
                </form>
              </Form>
            </Card>
          )}
        </TabsContent>

        {/* DISCONNECT */}
        <TabsContent value="disconnect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice
              provider="PayPal"
              action="disconnect"
              note="Contact the organization owner to manage payout API credentials."
            />
          ) : (
            <Card className="p-6 space-y-4">
              <h4 className="text-lg font-semibold">
                Disconnect PayPal Account
              </h4>
              <p className="text-muted-foreground">
                This removes the webhook registered in your PayPal account and
                deletes your stored credentials. Automatic payouts will stop.
              </p>
              <Button
                variant="destructive"
                className="w-full"
                onClick={() => disconnectMutation.mutate()}
                disabled={!connected || disconnectMutation.isPending}
              >
                {disconnectMutation.isPending ? (
                  <>
                    <Loader2 className="animate-spin h-4 w-4 mr-2" />
                    Disconnecting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4 mr-2" />
                    Disconnect PayPal
                  </>
                )}
              </Button>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
