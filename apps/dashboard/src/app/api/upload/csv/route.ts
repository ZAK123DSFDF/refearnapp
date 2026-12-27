import { NextResponse } from "next/server"
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3"
import { parsePaypalCSV } from "@/lib/server/internal/parsePaypalCSV"
import {
  isTremendousReportCSV,
  parseTremendousCSV,
} from "@/lib/server/internal/parseTremendousCSV"
import { processTremendousRewards } from "@/lib/server/internal/processTremendousRewards"
import {
  processTransactions,
  Transaction,
} from "@/lib/server/internal/processTransactions"
import { getUploadFile } from "@/lib/server/internal/getUploadFile"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { getTeamAuthAction } from "@/lib/server/team/getTeamAuthAction"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"

const s3Client = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
})

export const POST = handleRoute(
  "Upload and Process Payout CSV",
  async (request) => {
    const url = new URL(request.url)
    const orgId = url.searchParams.get("orgId")?.trim() || null
    const isTeam = url.searchParams.get("team") === "true"

    if (orgId) {
      if (isTeam) {
        await getTeamAuthAction(orgId)
      } else {
        await getOrgAuth(orgId)
      }
    }

    // 1. Get File from request
    const result = await getUploadFile(request)
    if (result instanceof Response) return result

    const { file, uploadPath } = result
    const csvText = await file.text()

    // 2. Branch: Tremendous digital rewards report CSV
    if (isTremendousReportCSV(csvText)) {
      if (!orgId) {
        throw new AppError({
          error: "MISSING_ORG_ID",
          toast: "Organization ID is required to process Tremendous CSV files.",
          status: 400,
        })
      }

      let parsed: ReturnType<typeof parseTremendousCSV>
      try {
        parsed = parseTremendousCSV(csvText)
      } catch (err: any) {
        throw new AppError({
          error: "INVALID_CSV",
          toast: err?.message || "The Tremendous CSV format is invalid.",
          status: 400,
        })
      }

      const summary = await processTremendousRewards(orgId, parsed.rewards)

      await s3Client.send(
        new PutObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME,
          Key: uploadPath,
          Body: csvText,
          ContentType: "text/csv",
        })
      )

      return NextResponse.json({
        ok: true,
        provider: "tremendous",
        toast: `Tremendous CSV processed: ${summary.recorded} recorded, ${summary.skippedAlreadyProcessed} skipped, ${summary.unmatched} unmatched`,
        summary,
      })
    }

    // 3. Branch: PayPal Mass Payout report CSV (existing flow)
    let parsed: ReturnType<typeof parsePaypalCSV>
    try {
      parsed = parsePaypalCSV(csvText)
    } catch {
      throw new AppError({
        error: "INVALID_CSV",
        toast:
          "CSV format not recognized. Upload a Tremendous Rewards Report or PayPal Mass Payout CSV.",
        status: 400,
      })
    }

    if (!parsed || !parsed.transactions) {
      throw new AppError({
        error: "INVALID_CSV",
        toast: "The PayPal CSV format is invalid or empty.",
        status: 400,
      })
    }

    const transactions: Transaction[] = parsed.transactions.map((t: any) => ({
      Unique_Identifier: t.Unique_Identifier,
      Recipient: t.Recipient,
      Status: t.Status,
      Amount: t.Amount.amount,
      Transaction_ID: t.Transaction_ID,
      Currency: t.Amount.currency || undefined,
    }))

    const batchOrderId =
      parsed.meta?.Batch_ID ?? parsed.meta?.Mass_Pay_Batch_ID ?? null

    const summary = await processTransactions(transactions, {
      orgId,
      orderId: batchOrderId,
    })

    await s3Client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: uploadPath,
        Body: csvText,
        ContentType: "text/csv",
      })
    )

    return NextResponse.json({
      ok: true,
      provider: "paypal",
      toast: `PayPal CSV processed: ${summary.paid} paid, ${summary.failed} failed, ${summary.pending} pending, ${summary.skipped} skipped`,
      summary,
      parsedData: parsed,
    })
  }
)
