"use client"

import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Send,
  Unplug,
  Zap,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
import {
  connectTremendousApiKey,
  disconnectTremendousApiKey,
  getTremendousAccountStatus,
  runTremendousPayoutNow,
  updateTremendousAutomationConfig,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/tremendousActions"

interface TremendousAutomationCardProps {
  orgId: string
}

export function TremendousAutomationCard({
  orgId,
}: TremendousAutomationCardProps) {
  const queryClient = useQueryClient()
  const [apiKey, setApiKey] = useState("")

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

  const invalidatePayouts = () => {
    queryClient.invalidateQueries({ queryKey: ["tremendous-status", orgId] })
    queryClient.invalidateQueries({ queryKey: ["payout-history", orgId] })
    queryClient.invalidateQueries({ queryKey: ["regular-payouts", orgId] })
    queryClient.invalidateQueries({ queryKey: ["unpaid-payouts", orgId] })
  }

  const connectMutation = useAppMutation(
    (key: string) => connectTremendousApiKey(orgId, key),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          setApiKey("")
          invalidatePayouts()
        }
      },
    }
  )

  const configMutation = useAppMutation(
    (input: { campaignId?: string; autoPayoutEnabled?: boolean }) =>
      updateTremendousAutomationConfig(orgId, input),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) invalidatePayouts()
      },
    }
  )

  const payNowMutation = useAppMutation(() => runTremendousPayoutNow(orgId), {
    affiliate: false,
    onSuccess: (res) => {
      if (res.ok) invalidatePayouts()
    },
  })

  const disconnectMutation = useAppMutation(
    () => disconnectTremendousApiKey(orgId),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) invalidatePayouts()
      },
    }
  )

  if (isPending) {
    return (
      <Card>
        <CardContent className="py-5 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading Tremendous automation...
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return (
      <Card>
        <CardContent className="py-5 text-sm text-red-700">
          Failed to load Tremendous status: {(error as Error).message}
        </CardContent>
      </Card>
    )
  }

  const connected = status?.connected === true

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-primary" />
          <CardTitle className="text-base">
            Tremendous Automated Payouts
          </CardTitle>
          {connected && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 uppercase">
              {status.environment}
            </span>
          )}
        </div>

        {connected && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disconnectMutation.isPending}
            onClick={() => disconnectMutation.mutate()}
            className="text-muted-foreground hover:text-destructive"
          >
            {disconnectMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Unplug className="h-3.5 w-3.5 mr-1.5" />
            )}
            Disconnect
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {!connected ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!apiKey.trim()) return
              connectMutation.mutate(apiKey.trim())
            }}
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <KeyRound className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="TEST_... or PROD_..."
                  className="pl-9"
                />
              </div>
              <Button
                type="submit"
                disabled={!apiKey.trim() || connectMutation.isPending}
                className="shrink-0"
              >
                {connectMutation.isPending && (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                )}
                Connect Tremendous
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Create a <strong>Read &amp; Write</strong> API key in Tremendous (
              <em>Team settings → Developers</em>) and select{" "}
              <strong>Allow from any IP address</strong>. Keys starting with{" "}
              <code>TEST_</code> automatically use Sandbox.
            </p>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Webhook status */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {status.webhookConnected ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Webhook connected (real-time verification active)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Webhook not registered — ensure WEBHOOK_BASE_URL uses HTTPS
                  and no other webhook exists in Tremendous
                </span>
              )}
            </div>

            {status.lastPayoutError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <strong>Last payout error:</strong> {status.lastPayoutError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              {/* Campaign selector */}
              <div className="space-y-1.5">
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

              {/* Pay Now button */}
              <div className="flex md:justify-end">
                <Button
                  type="button"
                  disabled={!status.campaignId || payNowMutation.isPending}
                  onClick={() => payNowMutation.mutate()}
                  className="w-full md:w-auto"
                >
                  {payNowMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4 mr-1.5" />
                  )}
                  Pay Now via Tremendous
                </Button>
              </div>
            </div>

            {/* Monthly Auto-Payout Switch */}
            <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/20 px-4 py-3">
              <div className="space-y-0.5">
                <Label
                  htmlFor="tremendous-auto-payout"
                  className="text-sm font-medium cursor-pointer"
                >
                  Enable Automatic Payouts
                </Label>
                <p className="text-xs text-muted-foreground">
                  Eligible past-hold commissions are paid automatically on the
                  1st of every month at 00:00 UTC.
                  {status.autoPayoutEnabled && status.nextPayoutAt && (
                    <>
                      {" "}
                      Next run:{" "}
                      <strong>
                        {new Date(status.nextPayoutAt).toUTCString()}
                      </strong>
                    </>
                  )}
                </p>
              </div>
              <Switch
                id="tremendous-auto-payout"
                checked={status.autoPayoutEnabled}
                disabled={configMutation.isPending || !status.campaignId}
                onCheckedChange={(checked) =>
                  configMutation.mutate({ autoPayoutEnabled: checked })
                }
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
