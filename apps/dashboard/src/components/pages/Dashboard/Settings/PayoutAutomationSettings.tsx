"use client"

import React from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Alert } from "@/components/arc/alert/alert"
import { Badge } from "@/components/arc/badge/badge"
import { Select } from "@/components/arc/select/select"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { Switch } from "@/components/arc/switch/switch"
import { useAppMutation } from "@/hooks/useAppMutation"
import {
  getTremendousAccountStatus,
  updateTremendousAutomationConfig,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/tremendousActions"
import {
  getPaypalAccountStatus,
  updatePaypalAutomationConfig,
} from "@/app/(organization)/organization/[orgId]/dashboard/payout/paypalActions"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

interface PayoutAutomationSettingsProps {
  orgId: string
}

export function PayoutAutomationSettings({
  orgId,
}: PayoutAutomationSettingsProps) {
  return (
    <section id="payout-automation" className={orgStyles.card}>
      <div className={orgStyles.cardHeader}>
        <div className={orgStyles.cardHeaderCopy}>
          <h2 className={orgStyles.cardTitle}>Payout automation</h2>
          <p className={orgStyles.cardMeta}>
            Automatically pay eligible commissions on the 1st of every month at
            00:00 UTC. Changes save immediately.
          </p>
        </div>
        <Link
          href={`/organization/${orgId}/dashboard/integration`}
          className={styles.linkButton}
        >
          Manage API keys
        </Link>
      </div>

      <TremendousAutomationRow orgId={orgId} />
      <PaypalAutomationRow orgId={orgId} />
    </section>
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
    <div className={styles.automationGroup}>
      <div className={styles.automationHead}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span className={styles.formSectionTitle}>Tremendous</span>
          {status?.connected && (
            <Badge
              tone={status.environment === "production" ? "warning" : "success"}
              size="sm"
            >
              {status.environment === "production" ? "Production" : "Sandbox"}
            </Badge>
          )}
        </div>

        {isPending ? (
          <Skeleton lines={1} label="Loading Tremendous status" />
        ) : !error && !status?.connected ? (
          <Link
            href={`/organization/${orgId}/dashboard/integration`}
            className={styles.linkButton}
          >
            Connect in integrations
          </Link>
        ) : null}
      </div>

      {error ? (
        <Alert tone="danger" title="Could not load Tremendous status">
          {(error as Error).message}
        </Alert>
      ) : !isPending && !status?.connected ? (
        <p className={styles.formSectionDesc}>
          Connect your Tremendous API key in Integrations to enable automatic
          payouts.
        </p>
      ) : status?.connected ? (
        <div style={{ display: "grid", gap: 12 }}>
          {!status.webhookConnected && (
            <Alert tone="warning" title="Webhook not registered">
              Verify your connection in Integrations.
            </Alert>
          )}

          {status.lastPayoutError && (
            <Alert tone="danger" title="Last payout error">
              {status.lastPayoutError}
            </Alert>
          )}

          <div style={{ maxWidth: 360 }}>
            <Select
              label="Tremendous campaign"
              placeholder="Select a campaign"
              value={status.campaignId ?? ""}
              disabled={configMutation.isPending}
              options={status.campaigns.map((c) => ({
                value: c.id,
                label: c.name,
              }))}
              onValueChange={(campaignId) =>
                configMutation.mutate({ campaignId })
              }
            />
          </div>

          <div className={styles.automationSwitchRow}>
            <div>
              <p className={styles.formSectionTitle}>
                Enable automatic payouts
              </p>
              <p className={styles.formSectionDesc}>
                {status.autoPayoutEnabled && status.nextPayoutAt
                  ? `Next run: ${new Date(status.nextPayoutAt).toUTCString()}`
                  : "Off. Payouts are only sent when you trigger them manually."}
              </p>
            </div>
            <Switch
              aria-label="Enable Tremendous automatic payouts"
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
    <div className={styles.automationGroup}>
      <div className={styles.automationHead}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span className={styles.formSectionTitle}>PayPal</span>
          {status?.connected && (
            <Badge
              tone={status.environment === "production" ? "warning" : "success"}
              size="sm"
            >
              {status.environment === "production" ? "Production" : "Sandbox"}
            </Badge>
          )}
        </div>

        {isPending ? (
          <Skeleton lines={1} label="Loading PayPal status" />
        ) : !error && !status?.connected ? (
          <Link
            href={`/organization/${orgId}/dashboard/integration`}
            className={styles.linkButton}
          >
            Connect in integrations
          </Link>
        ) : null}
      </div>

      {error ? (
        <Alert tone="danger" title="Could not load PayPal status">
          {(error as Error).message}
        </Alert>
      ) : !isPending && !status?.connected ? (
        <p className={styles.formSectionDesc}>
          Connect your PayPal Payouts API credentials in Integrations to enable
          automatic payouts.
        </p>
      ) : status?.connected ? (
        <div style={{ display: "grid", gap: 12 }}>
          {!status.webhookConnected && (
            <Alert tone="warning" title="Webhook not registered">
              Verify your connection in Integrations.
            </Alert>
          )}

          {status.lastPayoutError && (
            <Alert tone="danger" title="Last payout error">
              {status.lastPayoutError}
            </Alert>
          )}

          <div className={styles.automationSwitchRow}>
            <div>
              <p className={styles.formSectionTitle}>
                Enable automatic payouts
              </p>
              <p className={styles.formSectionDesc}>
                {status.autoPayoutEnabled && status.nextPayoutAt
                  ? `Next run: ${new Date(status.nextPayoutAt).toUTCString()}`
                  : "Off. Payouts are only sent when you trigger them manually."}
              </p>
            </div>
            <Switch
              aria-label="Enable PayPal automatic payouts"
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
