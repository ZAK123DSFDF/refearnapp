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
import EmbedCheckout from "@/components/pages/Dashboard/Integration/Paddle/EmbedCheckout"
import { OwnerOnlyIntegrationNotice } from "@/components/pages/Dashboard/Integration/OwnerOnlyIntegrationNotice"
import { PADDLE_REQUIRED_PERMISSIONS } from "@/util/integration/paddle/constants"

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

  // Connection status (verified live against Paddle by the backend; owner-only)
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
          title: "Failed to Load Paddle Status",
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
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="animate-spin h-6 w-6 text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h3 className="text-xl font-semibold">Paddle Integration</h3>
      <Tabs defaultValue="connect" className="w-full">
        <TabsList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 w-full h-auto gap-3 p-2">
          <TabsTrigger value="connect">Connect</TabsTrigger>
          <TabsTrigger value="disconnect">Disconnect</TabsTrigger>
          <TabsTrigger value="embedScript">Embed Script</TabsTrigger>
          <TabsTrigger value="track-signup">Track Signup</TabsTrigger>
          <TabsTrigger value="embedCheckout">Embed Checkout</TabsTrigger>
        </TabsList>

        {/* CONNECT */}
        <TabsContent value="connect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice provider="Paddle" action="connect" />
          ) : (
            <Card className="p-6 space-y-5">
              <h4 className="text-lg font-semibold">
                Connect Your Paddle Account
              </h4>

              {data?.connected ? (
                <div className="space-y-3">
                  <p className="text-green-600 font-medium">✅ Connected</p>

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
                  <ol className="list-decimal pl-6 space-y-2 text-sm">
                    <li>
                      Log in to Paddle, click your <strong>profile</strong>,
                      then go to{" "}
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
                      <div className="mt-2 flex flex-wrap gap-2">
                        {PADDLE_REQUIRED_PERMISSIONS.map((p) => (
                          <code
                            key={p}
                            className="bg-muted px-2 py-0.5 rounded text-xs"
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
                  <p className="text-sm text-muted-foreground">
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
                  className="space-y-4"
                >
                  <InputField
                    control={form.control}
                    name="apiKey"
                    label="Paddle API Key"
                    placeholder="pdl_live_apikey_..."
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
                      "Connect Paddle"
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
            <OwnerOnlyIntegrationNotice provider="Paddle" action="disconnect" />
          ) : (
            <Card className="p-6 space-y-4">
              <h4 className="text-lg font-semibold">
                Disconnect Paddle Account
              </h4>
              <p className="text-muted-foreground">
                This removes the webhook destination we created in your Paddle
                account and deletes your stored API key.
              </p>
              <p className="text-sm text-muted-foreground">
                For extra safety you can also revoke the key in click your{" "}
                <strong>profile</strong>, then go to{" "}
                <strong>Settings → Developer Tools → Authentication</strong>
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
                    Disconnect Paddle
                  </>
                )}
              </Button>
            </Card>
          )}
        </TabsContent>

        {/* EMBED SCRIPT */}
        <TabsContent value="embedScript">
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
        <TabsContent value="embedCheckout">
          <EmbedCheckout />
        </TabsContent>
      </Tabs>
    </div>
  )
}
