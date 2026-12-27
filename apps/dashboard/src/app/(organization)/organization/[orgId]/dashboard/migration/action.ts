"use server"

import { handleAction } from "@/lib/handleAction"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { AppError } from "@/lib/exceptions"
import type { ActionResult } from "@/lib/types/organization/response"
import type {
  MigrationDomainContext,
  MigrationImportOptions,
  MigrationPreview,
  MigrationProvider,
  MigrationResult,
  NormalizedMigrationData,
} from "@/lib/types/migration"
import type { Currency } from "@/db/schema"
import { fetchRewardfulData } from "@/lib/server/migration/rewardful"
import { fetchToltData } from "@/lib/server/migration/tolt"
import { fetchFirstPromoterData } from "@/lib/server/migration/firstpromoter"
import { importNormalizedData } from "@/lib/server/migration/importNormalizedData"
import { getMigrationDomainContext } from "@/lib/server/migration/getMigrationDomainContext"

async function fetchProviderData(
  provider: MigrationProvider,
  apiKey: string,
  fallbackCurrency: Currency,
  accountId?: string
): Promise<NormalizedMigrationData> {
  switch (provider) {
    case "rewardful":
      return fetchRewardfulData(apiKey, fallbackCurrency)
    case "tolt":
      return fetchToltData(apiKey, fallbackCurrency)
    case "firstpromoter":
      return fetchFirstPromoterData(apiKey, accountId, fallbackCurrency)
    default:
      throw new AppError({
        status: 400,
        error: "Unsupported migration provider",
        toast: "Unsupported migration provider.",
      })
  }
}

export async function getMigrationContext({
  orgId,
}: {
  orgId: string
}): Promise<ActionResult<MigrationDomainContext>> {
  return handleAction("getMigrationContext", async () => {
    await getOrgAuth(orgId)
    const data = await getMigrationDomainContext(orgId)
    return { ok: true, data }
  })
}

export async function previewMigration({
  orgId,
  provider,
  apiKey,
  accountId,
}: {
  orgId: string
  provider: MigrationProvider
  apiKey: string
  accountId?: string
}): Promise<ActionResult<MigrationPreview>> {
  return handleAction("previewMigration", async () => {
    const auth = await getOrgAuth(orgId)
    const data = await fetchProviderData(
      provider,
      apiKey,
      (auth.currency as Currency) || "USD",
      accountId
    )

    const preview: MigrationPreview = {
      provider: data.provider,
      campaigns: data.campaigns,
      counts: {
        campaigns: data.campaigns.length,
        affiliates: data.affiliates.length,
        links: data.links.length,
        coupons: data.coupons.length,
        referrals: data.referrals.filter((r) => r.state !== "visitor").length,
        commissions: data.commissions.length,
        paidPayouts: data.payouts.filter((p) => p.state === "paid").length,
        totalVisitors: data.links.reduce((sum, l) => sum + l.visitors, 0),
        wiseEmailCount: data.affiliates.filter((a) => !!a.wiseEmail).length,
      },
      warnings: data.warnings,
    }

    return {
      ok: true,
      data: preview,
      toast: `Connected to ${provider}. Found ${preview.counts.affiliates} affiliates.`,
    }
  })
}

export async function runMigration({
  orgId,
  provider,
  apiKey,
  accountId,
  options,
}: {
  orgId: string
  provider: MigrationProvider
  apiKey: string
  accountId?: string
  options: MigrationImportOptions
}): Promise<ActionResult<MigrationResult>> {
  return handleAction("runMigration", async () => {
    const auth = await getOrgAuth(orgId)
    const data = await fetchProviderData(
      provider,
      apiKey,
      (auth.currency as Currency) || "USD",
      accountId
    )

    const result = await importNormalizedData(orgId, data, options)

    return {
      ok: true,
      data: result,
      toast: `Migration complete! Imported ${result.stats.affiliatesCreated} new affiliates and ${result.stats.commissionsCreated} commissions.`,
    }
  })
}
