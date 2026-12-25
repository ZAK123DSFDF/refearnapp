"use client"

import * as React from "react"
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
  connectPaypalApiKey,
  disconnectPaypalApiKey,
  getPaypalAccountStatus,
  runPaypalPayoutNow,
  updatePaypalAutomationConfig,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/paypalActions"

interface PaypalAutomationCardProps {
  orgId: string
}

export function PaypalAutomationCard({ orgId }: PaypalAutomationCardProps) {
  const queryClient = useQueryClient()
  const [clientId, setClientId] = useState("")
  const [clientSecret, setClientSecret] = useState("")
  const [environment, setEnvironment] = useState<"sandbox" | "production">(
    "sandbox"
  )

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

  const invalidatePayouts = () => {
    queryClient.invalidateQueries({ queryKey: ["paypal-status", orgId] })
    queryClient.invalidateQueries({ queryKey: ["payout-history", orgId] })
    queryClient.invalidateQueries({ queryKey: ["regular-payouts", orgId] })
    queryClient.invalidateQueries({ queryKey: ["unpaid-payouts", orgId] })
  }

  const connectMutation = useAppMutation(
    (payload: {
      clientId: string
      clientSecret: string
      environment: "sandbox" | "production"
    }) => connectPaypalApiKey(orgId, payload),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) {
          setClientId("")
          setClientSecret("")
          invalidatePayouts()
        }
      },
    }
  )

  const configMutation = useAppMutation(
    (autoPayoutEnabled: boolean) =>
      updatePaypalAutomationConfig(orgId, { autoPayoutEnabled }),
    {
      affiliate: false,
      onSuccess: (res) => {
        if (res.ok) invalidatePayouts()
      },
    }
  )

  const payNowMutation = useAppMutation(() => runPaypalPayoutNow(orgId), {
    affiliate: false,
    onSuccess: (res) => {
      if (res.ok) invalidatePayouts()
    },
  })

  const disconnectMutation = useAppMutation(
    () => disconnectPaypalApiKey(orgId),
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
          Loading PayPal automation...
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return (
      <Card>
        <CardContent className="py-5 text-sm text-red-700">
          Failed to load PayPal status: {(error as Error).message}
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
          <CardTitle className="text-base">PayPal Automated Payouts</CardTitle>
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
              if (!clientId.trim() || !clientSecret.trim()) return
              connectMutation.mutate({
                clientId: clientId.trim(),
                clientSecret: clientSecret.trim(),
                environment,
              })
            }}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div className="relative">
                <KeyRound className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="PayPal Client ID"
                  className="pl-9"
                />
              </div>
              <Input
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder="PayPal Client Secret"
              />
              <Select
                value={environment}
                onValueChange={(v) =>
                  setEnvironment(v as "sandbox" | "production")
                }
              >
                <SelectTrigger affiliate={false}>
                  <SelectValue placeholder="Environment" />
                </SelectTrigger>
                <SelectContent affiliate={false}>
                  <SelectItem value="sandbox" affiliate={false}>
                    Sandbox
                  </SelectItem>
                  <SelectItem value="production" affiliate={false}>
                    Production (Live)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Create a REST app at <em>developer.paypal.com</em> with{" "}
                <strong>Payouts</strong> enabled. Pulls from your PayPal balance.
              </p>
              <Button
                type="submit"
                disabled={
                  !clientId.trim() ||
                  !clientSecret.trim() ||
                  connectMutation.isPending
                }
                className="shrink-0"
              >
                {connectMutation.isPending && (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                )}
                Connect PayPal
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs">
                {status.webhookConnected ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Webhook connected (real-time verification active)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Webhook not registered — ensure WEBHOOK_BASE_URL uses HTTPS
                  </span>
                )}
              </div>

              <Button
                type="button"
                disabled={payNowMutation.isPending}
                onClick={() => payNowMutation.mutate()}
              >
                {payNowMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Send className="h-4 w-4 mr-1.5" />
                )}
                Pay Now via PayPal
              </Button>
            </div>

            {status.lastPayoutError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <strong>Last payout error:</strong> {status.lastPayoutError}
              </div>
            )}

            <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/20 px-4 py-3">
              <div className="space-y-0.5">
                <Label
                  htmlFor="paypal-auto-payout"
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
                id="paypal-auto-payout"
                checked={status.autoPayoutEnabled}
                disabled={configMutation.isPending}
                onCheckedChange={(checked) => configMutation.mutate(checked)}
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
