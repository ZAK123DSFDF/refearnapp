"use client"

import React from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Loader2, Zap } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAppMutation } from "@/hooks/useAppMutation"
import type { PayoutProvider } from "@/db/schema"
import {
  getTremendousAccountStatus,
  updateTremendousAutomationConfig,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/tremendousActions"
import {
  getPaypalAccountStatus,
  updatePaypalAutomationConfig,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/paypalActions"

interface PayoutAutomationSettingsProps {
  orgId: string
}

export function PayoutAutomationSettings({
  orgId,
}: PayoutAutomationSettingsProps) {
  return (
    <Card id="payout-automation">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-primary" />
              Payout Automation
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Automatically pay eligible commissions on the 1st of every month
              at 00:00 UTC—independent of which methods are shown to new
              affiliates. Changes here save immediately.
            </p>
          </div>
          <Button variant="outline" size="sm" asChild className="w-fit">
            <Link href={`/organization/${orgId}/dashboard/integration`}>
              Manage API Keys
            </Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <TremendousAutomationRow orgId={orgId} />
        <PaypalAutomationRow orgId={orgId} />
      </CardContent>
    </Card>
  )
}

function TremendousAutomationRow({ orgId }: { orgId: string }) {
  const queryClient = useQueryClient()

  const {
    data: status,
    isPending,
    error,
  } = useQuery({
    queryKey: ["tremendous-status", orgId],
    enabled: Boolean(orgId),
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

  const configMutation = useAppMutation(
    (input: { campaignId?: string; autoPayoutEnabled?: boolean }) =>
      updateTremendousAutomationConfig(orgId, input),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          queryClient.invalidateQueries({
            queryKey: ["tremendous-status", orgId],
          })
        }
      },
    }
  )

  return (
    <div className="rounded-lg border p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm">Tremendous</span>
          {status?.connected && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 uppercase">
              {status.environment}
            </span>
          )}
        </div>

        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : !error && !status?.connected ? (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/organization/${orgId}/dashboard/integration`}>
              Connect in Integrations
            </Link>
          </Button>
        ) : null}
      </div>

      {error ? (
        <p className="text-xs text-red-700">{(error as Error).message}</p>
      ) : !isPending && !status?.connected ? (
        <p className="text-xs text-muted-foreground">
          Connect your Tremendous API key in Integrations to enable automatic
          payouts.
        </p>
      ) : status?.connected ? (
        <div className="space-y-3">
          {!status.webhookConnected && (
            <p className="inline-flex items-center gap-1.5 text-xs text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Webhook not registered — verify your connection in Integrations.
            </p>
          )}

          {status.lastPayoutError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <strong>Last payout error:</strong> {status.lastPayoutError}
            </div>
          )}

          <div className="max-w-sm space-y-1.5">
            <Label className="text-xs">Tremendous Campaign</Label>
            <Select
              value={status.campaignId ?? ""}
              disabled={configMutation.isPending}
              onValueChange={(campaignId) =>
                configMutation.mutate({ campaignId })
              }
            >
              <SelectTrigger affiliate={false}>
                <SelectValue placeholder="Select a campaign" />
              </SelectTrigger>
              <SelectContent affiliate={false}>
                {status.campaigns.map((c) => (
                  <SelectItem affiliate={false} key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/20 px-4 py-3">
            <div className="space-y-0.5">
              <Label
                htmlFor="settings-tremendous-auto-payout"
                className="text-sm font-medium cursor-pointer"
              >
                Enable Automatic Payouts
              </Label>
              <p className="text-xs text-muted-foreground">
                {status.autoPayoutEnabled && status.nextPayoutAt ? (
                  <>
                    Next run:{" "}
                    <strong>
                      {new Date(status.nextPayoutAt).toUTCString()}
                    </strong>
                  </>
                ) : (
                  "Off — payouts are only sent when you trigger them manually."
                )}
              </p>
            </div>
            <Switch
              id="settings-tremendous-auto-payout"
              checked={status.autoPayoutEnabled}
              disabled={configMutation.isPending || !status.campaignId}
              onCheckedChange={(checked) =>
                configMutation.mutate({ autoPayoutEnabled: checked })
              }
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}

function PaypalAutomationRow({ orgId }: { orgId: string }) {
  const queryClient = useQueryClient()

  const {
    data: status,
    isPending,
    error,
  } = useQuery({
    queryKey: ["paypal-status", orgId],
    enabled: Boolean(orgId),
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

  const configMutation = useAppMutation(
    (autoPayoutEnabled: boolean) =>
      updatePaypalAutomationConfig(orgId, { autoPayoutEnabled }),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          queryClient.invalidateQueries({ queryKey: ["paypal-status", orgId] })
        }
      },
    }
  )

  return (
    <div className="rounded-lg border p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm">PayPal</span>
          {status?.connected && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 uppercase">
              {status.environment}
            </span>
          )}
        </div>

        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : !error && !status?.connected ? (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/organization/${orgId}/dashboard/integration`}>
              Connect in Integrations
            </Link>
          </Button>
        ) : null}
      </div>

      {error ? (
        <p className="text-xs text-red-700">{(error as Error).message}</p>
      ) : !isPending && !status?.connected ? (
        <p className="text-xs text-muted-foreground">
          Connect your PayPal Payouts API credentials in Integrations to enable
          automatic payouts.
        </p>
      ) : status?.connected ? (
        <div className="space-y-3">
          {!status.webhookConnected && (
            <p className="inline-flex items-center gap-1.5 text-xs text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Webhook not registered — verify your connection in Integrations.
            </p>
          )}

          {status.lastPayoutError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <strong>Last payout error:</strong> {status.lastPayoutError}
            </div>
          )}

          <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/20 px-4 py-3">
            <div className="space-y-0.5">
              <Label
                htmlFor="settings-paypal-auto-payout"
                className="text-sm font-medium cursor-pointer"
              >
                Enable Automatic Payouts
              </Label>
              <p className="text-xs text-muted-foreground">
                {status.autoPayoutEnabled && status.nextPayoutAt ? (
                  <>
                    Next run:{" "}
                    <strong>
                      {new Date(status.nextPayoutAt).toUTCString()}
                    </strong>
                  </>
                ) : (
                  "Off — payouts are only sent when you trigger them manually."
                )}
              </p>
            </div>
            <Switch
              id="settings-paypal-auto-payout"
              checked={status.autoPayoutEnabled}
              disabled={configMutation.isPending}
              onCheckedChange={(checked) => configMutation.mutate(checked)}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
