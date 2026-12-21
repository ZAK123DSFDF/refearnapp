"use client"

import React from "react"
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
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"
import { AppResponse, useAppMutation } from "@/hooks/useAppMutation"
import FrameworkInstructions from "@/components/pages/Dashboard/Integration/FrameworkInstructions"
import SignupTrackingInstructions from "@/components/pages/Dashboard/Integration/SignupTrackingInstructions"
import EmbedPolarCheckout from "@/components/pages/Dashboard/Integration/Polar/EmbedPolarCheckout"
import { OwnerOnlyIntegrationNotice } from "@/components/pages/Dashboard/Integration/OwnerOnlyIntegrationNotice"
import { POLAR_REQUIRED_SCOPES } from "@/util/integration/polar/constants"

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

  // Connection status (verified live against Polar by the backend)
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
          title: "Failed to Load Polar Status",
          description:
            data.toast || "Something went wrong while checking Polar status.",
          affiliate: false,
        })
      }
      return data
    },
  })

  // Connect: backend validates the token, creates the webhook, imports discounts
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

  // Disconnect: backend deletes the webhook endpoint and the stored token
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
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="animate-spin h-6 w-6 text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h3 className="text-xl font-semibold">Polar Integration</h3>
      <Tabs defaultValue="connect" className="w-full">
        <TabsList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 w-full h-auto gap-3 p-2">
          <TabsTrigger value="connect">Connect</TabsTrigger>
          <TabsTrigger value="disconnect">Disconnect</TabsTrigger>
          <TabsTrigger value="embed-script">Embed Script</TabsTrigger>
          <TabsTrigger value="track-signup">Track Signup</TabsTrigger>
          <TabsTrigger value="embed-checkout">Embed Checkout</TabsTrigger>
        </TabsList>

        {/* CONNECT */}
        <TabsContent value="connect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice provider="Polar" action="connect" />
          ) : (
          <Card className="p-6 space-y-5">
            <h4 className="text-lg font-semibold">
              Connect Your Polar Account
            </h4>

            {data?.connected ? (
              <div className="space-y-3">
                <p className="text-green-600 font-medium">✅ Connected</p>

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
                <ol className="list-decimal pl-6 space-y-2 text-sm">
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
                    <div className="mt-2 flex flex-wrap gap-2">
                      {POLAR_REQUIRED_SCOPES.map((s) => (
                        <code
                          key={s}
                          className="bg-muted px-2 py-0.5 rounded text-xs"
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
                <p className="text-sm text-muted-foreground">
                  We use the token to read your orders, subscriptions and
                  discounts, and to create a webhook endpoint automatically. The
                  token is stored encrypted. You don&apos;t need to set up
                  anything else in Polar.
                </p>
              </>
            )}

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-4"
              >
                <InputField
                  control={form.control}
                  name="accessToken"
                  label="Polar Access Token"
                  placeholder="polar_oat_..."
                  type="password"
                  icon={KeyRound}
                  disabled={!!data?.connected}
                  affiliate={false}
                />
                <Button
                  type="submit"
                  className="w-full"
                  disabled={!!data?.connected || connectMutation.isPending}
                >
                  {connectMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Connecting...
                    </>
                  ) : data?.connected ? (
                    "Already Connected"
                  ) : (
                    "Connect Polar"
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
            <OwnerOnlyIntegrationNotice provider="Polar" action="disconnect" />
          ) : (
          <Card className="p-6 space-y-4">
            <h4 className="text-lg font-semibold">Disconnect Polar Account</h4>
            <p className="text-muted-foreground">
              This removes the webhook endpoint we created in your Polar
              organization and deletes your stored access token.
            </p>
            <p className="text-sm text-muted-foreground">
              For extra safety you can also revoke the token in{" "}
              <strong>Settings → Access Tokens</strong> inside Polar.
            </p>
            <Button
              variant="destructive"
              className="w-full"
              onClick={() => disconnectMutation.mutate()}
              disabled={!data?.connected || disconnectMutation.isPending}
            >
              {disconnectMutation.isPending ? (
                <>
                  <Loader2 className="animate-spin h-4 w-4 mr-2" />
                  Disconnecting...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Disconnect Polar
                </>
              )}
            </Button>
          </Card>
          )}
        </TabsContent>

        {/* EMBED SCRIPT */}
        <TabsContent value="embed-script">
          <Card className="p-6 space-y-4">
            <h4 className="text-lg font-semibold">Embed the Tracking Script</h4>
            <p className="text-muted-foreground">
              After connecting, embed the following script for tracking.
            </p>
            <FrameworkInstructions />
          </Card>
        </TabsContent>

        {/* TRACK SIGNUP */}
        <TabsContent value="track-signup">
          <Card className="p-6">
            <SignupTrackingInstructions />
          </Card>
        </TabsContent>

        {/* EMBED CHECKOUT */}
        <TabsContent value="embed-checkout">
          <EmbedPolarCheckout />
        </TabsContent>
      </Tabs>
    </div>
  )
}
