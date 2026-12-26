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
  connectTremendousApiKey,
  disconnectTremendousApiKey,
  getTremendousAccountStatus,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/tremendousActions"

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
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="animate-spin h-6 w-6 text-muted-foreground" />
      </div>
    )
  }

  const connected = data?.connected === true

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <h3 className="text-xl font-semibold">Tremendous Integration</h3>
        {connected && (
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 uppercase">
            {data.environment}
          </span>
        )}
      </div>

      <Tabs defaultValue="connect" className="w-full">
        <TabsList className="grid grid-cols-1 sm:grid-cols-2 w-full sm:w-fit h-auto gap-2 p-2">
          <TabsTrigger value="connect">Connect</TabsTrigger>
          <TabsTrigger value="disconnect">Disconnect</TabsTrigger>
        </TabsList>

        {/* CONNECT */}
        <TabsContent value="connect">
          {isTeam ? (
            <OwnerOnlyIntegrationNotice
              provider="Tremendous"
              action="connect"
              note="Contact the organization owner to manage payout API credentials."
            />
          ) : (
            <Card className="p-6 space-y-5">
              <h4 className="text-lg font-semibold">
                Connect Your Tremendous Account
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
                      Ensure <code>WEBHOOK_BASE_URL</code> uses HTTPS and no
                      other webhook exists in your Tremendous account.
                    </InfoCard>
                  )}

                  {data.lastPayoutError && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                      <strong>Last payout error:</strong> {data.lastPayoutError}
                    </div>
                  )}

                  <p className="text-sm text-muted-foreground">
                    Choose your campaign and enable monthly automatic payouts in{" "}
                    <Link
                      href={`/organization/${orgId}/dashboard/settings`}
                      className="text-primary underline underline-offset-4"
                    >
                      Settings
                    </Link>
                    . You can trigger manual payouts from{" "}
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
                <ol className="list-decimal pl-6 space-y-2 text-sm">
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
                    <code className="bg-muted px-1.5 py-0.5 rounded text-xs">
                      TEST_
                    </code>{" "}
                    automatically use Sandbox.
                  </li>
                </ol>
              )}

              <Form {...form}>
                <form
                  onSubmit={form.handleSubmit(onSubmit)}
                  className="space-y-4"
                >
                  <InputField
                    control={form.control}
                    name="apiKey"
                    label="Tremendous API Key"
                    placeholder="TEST_... or PROD_..."
                    type="password"
                    icon={KeyRound}
                    disabled={connected}
                    affiliate={false}
                  />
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
                      "Connect Tremendous"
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
              provider="Tremendous"
              action="disconnect"
              note="Contact the organization owner to manage payout API credentials."
            />
          ) : (
            <Card className="p-6 space-y-4">
              <h4 className="text-lg font-semibold">
                Disconnect Tremendous Account
              </h4>
              <p className="text-muted-foreground">
                This removes the webhook registered in your Tremendous account
                and deletes your stored API key. Automatic payouts will stop.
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
                    Disconnect Tremendous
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
