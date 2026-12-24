import { db } from "@/db/drizzle"
import {
  affiliate,
  affiliatePayoutMethod,
  Currency,
  payoutBatch,
  payoutRecord,
  payoutReference,
} from "@/db/schema"
import { and, desc, eq, inArray } from "drizzle-orm"
import { TremendousReportRow } from "@/lib/server/internal/parseTremendousCSV"
import { markRefInvoicesPaidWithSnapshot } from "@/lib/server/internal/processTransactions"

export interface ProcessTremendousResult {
  total: number
  recorded: number
  skippedAlreadyProcessed: number
  unmatched: number
  updatedInvoices: number
  batchId: string | null
  unmatchedItems: {
    rewardId: string
    email: string
    amount: number
    currency: string
  }[]
}

export async function processTremendousRewards(
  orgId: string,
  rewards: TremendousReportRow[]
): Promise<ProcessTremendousResult> {
  // Deduplicate rows inside the same uploaded CSV by rewardId
  const uniqueMap = new Map<string, TremendousReportRow>()
  for (const r of rewards) {
    if (!uniqueMap.has(r.rewardId)) {
      uniqueMap.set(r.rewardId, r)
    }
  }
  const uniqueRewards = Array.from(uniqueMap.values())

  if (uniqueRewards.length === 0) {
    return {
      total: 0,
      recorded: 0,
      skippedAlreadyProcessed: 0,
      unmatched: 0,
      updatedInvoices: 0,
      batchId: null,
      unmatchedItems: [],
    }
  }

  return db.transaction(async (tx) => {
    // 1. Skip reward IDs already recorded in payout_record (idempotent re-uploads)
    const incomingRewardIds = uniqueRewards.map((r) => r.rewardId)
    const existingRewards = await tx
      .select({ externalRewardId: payoutRecord.externalRewardId })
      .from(payoutRecord)
      .where(
        and(
          eq(payoutRecord.orgId, orgId),
          inArray(payoutRecord.externalRewardId, incomingRewardIds)
        )
      )

    const alreadyProcessed = new Set(
      existingRewards
        .map((r) => r.externalRewardId)
        .filter((id): id is string => Boolean(id))
    )

    // 2. Load affiliates + connected Tremendous emails for this org
    const orgAffiliates = await tx
      .select({
        affiliateId: affiliate.id,
        affiliateEmail: affiliate.email,
        tremendousEmail: affiliatePayoutMethod.accountIdentifier,
      })
      .from(affiliate)
      .leftJoin(
        affiliatePayoutMethod,
        and(
          eq(affiliatePayoutMethod.affiliateId, affiliate.id),
          eq(affiliatePayoutMethod.provider, "tremendous")
        )
      )
      .where(eq(affiliate.organizationId, orgId))

    const emailToAffiliateId = new Map<string, string>()
    for (const a of orgAffiliates) {
      if (a.tremendousEmail) {
        emailToAffiliateId.set(
          a.tremendousEmail.trim().toLowerCase(),
          a.affiliateId
        )
      }
      const baseEmail = a.affiliateEmail.trim().toLowerCase()
      if (!emailToAffiliateId.has(baseEmail)) {
        emailToAffiliateId.set(baseEmail, a.affiliateId)
      }
    }

    // 3. Load Tremendous payout references (newest first) & exclude already-paid refs
    const [refs, usedRefsRows] = await Promise.all([
      tx
        .select()
        .from(payoutReference)
        .where(
          and(
            eq(payoutReference.orgId, orgId),
            eq(payoutReference.provider, "tremendous")
          )
        )
        .orderBy(desc(payoutReference.createdAt)),
      tx
        .select({ refId: payoutRecord.refId })
        .from(payoutRecord)
        .where(
          and(
            eq(payoutRecord.orgId, orgId),
            eq(payoutRecord.provider, "tremendous")
          )
        ),
    ])

    const usedRefIds = new Set(
      usedRefsRows.map((r) => r.refId).filter((id): id is string => Boolean(id))
    )

    const toInsert: {
      affiliateId: string
      refId: string | null
      reward: TremendousReportRow
    }[] = []

    let skippedAlreadyProcessed = 0
    const unmatchedItems: ProcessTremendousResult["unmatchedItems"] = []

    for (const reward of uniqueRewards) {
      if (alreadyProcessed.has(reward.rewardId)) {
        skippedAlreadyProcessed++
        continue
      }

      const affiliateId = emailToAffiliateId.get(reward.recipientEmail)
      if (!affiliateId) {
        unmatchedItems.push({
          rewardId: reward.rewardId,
          email: reward.recipientEmail,
          amount: reward.amount,
          currency: reward.currencyCode,
        })
        continue
      }

      // Prefer exact unused refId matching (affiliate + currency + amount ± 0.01)
      let matchedRef = refs.find((ref) => {
        if (usedRefIds.has(ref.refId) || ref.affiliateId !== affiliateId) {
          return false
        }
        const amountMatch =
          ref.expectedAmount === null ||
          Math.abs(Number(ref.expectedAmount) - reward.amount) <= 0.01
        const currencyMatch =
          ref.currency === null || ref.currency === reward.currencyCode
        return amountMatch && currencyMatch
      })

      // Fallback: latest unused ref for this affiliate (if org adjusted amount in Tremendous)
      if (!matchedRef) {
        matchedRef = refs.find(
          (ref) => !usedRefIds.has(ref.refId) && ref.affiliateId === affiliateId
        )
      }

      if (matchedRef) {
        usedRefIds.add(matchedRef.refId)
      }

      toInsert.push({
        affiliateId,
        refId: matchedRef?.refId ?? null,
        reward,
      })
    }

    if (toInsert.length === 0) {
      return {
        total: uniqueRewards.length,
        recorded: 0,
        skippedAlreadyProcessed,
        unmatched: unmatchedItems.length,
        updatedInvoices: 0,
        batchId: null,
        unmatchedItems,
      }
    }

    // 4. Create 1 payout_batch representing this CSV upload
    const batchTotal = toInsert.reduce((sum, i) => sum + i.reward.amount, 0)
    const batchCurrency = (toInsert[0].reward.currencyCode ||
      "USD") as Currency

    const [batch] = await tx
      .insert(payoutBatch)
      .values({
        orgId,
        provider: "tremendous",
        totalAmount: batchTotal.toFixed(2),
        currency: batchCurrency,
        itemCount: toInsert.length,
      })
      .returning({ id: payoutBatch.id })

    // 5. Mark invoices paid + insert payout_record rows with Ref ID & Reward/Order IDs
    const now = new Date()
    let updatedInvoices = 0

    for (const item of toInsert) {
      const snapshot = item.refId
        ? await markRefInvoicesPaidWithSnapshot(tx, item.refId)
        : []
      updatedInvoices += snapshot.length

      await tx.insert(payoutRecord).values({
        batchId: batch.id,
        refId: item.refId,
        orgId,
        affiliateId: item.affiliateId,
        provider: "tremendous",
        amount: item.reward.amount.toFixed(2),
        currency: (item.reward.currencyCode || "USD") as Currency,
        verificationStatus: "unverified",
        externalRewardId: item.reward.rewardId,
        externalOrderId: item.reward.orderId,
        paidAt: now,
        paidInvoiceSnapshot: snapshot,
      })
    }

    return {
      total: uniqueRewards.length,
      recorded: toInsert.length,
      skippedAlreadyProcessed,
      unmatched: unmatchedItems.length,
      updatedInvoices,
      batchId: batch.id,
      unmatchedItems,
    }
  })
}
