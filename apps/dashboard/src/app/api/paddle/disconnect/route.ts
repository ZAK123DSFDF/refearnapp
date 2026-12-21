import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organizationPaddleAccount } from "@/db/schema"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { getTeamAuthAction } from "@/lib/server/team/getTeamAuthAction"
import { decrypt } from "@/lib/server/encryption"
import { getPaddleAccount } from "@/lib/server/organization/getPaddleAccount"
import { deletePaddleNotificationSetting } from "@/lib/server/paddle/paddleApi"

export const POST = handleRoute("Paddle Disconnect", async (req) => {
  const { orgId, isTeam } = (await req.json().catch(() => ({}))) as {
    orgId?: string
    isTeam?: boolean
  }

  if (!orgId) {
    throw new AppError({
      error: "MISSING_ORG_ID",
      toast: "Organization ID is required",
      status: 400,
    })
  }

  if (isTeam) {
    await getTeamAuthAction(orgId)
  } else {
    await getOrgAuth(orgId)
  }

  const account = await getPaddleAccount(orgId)
  if (!account) {
    throw new AppError({
      error: "NOT_FOUND",
      toast: "No Paddle account connected for this organization",
      status: 404,
    })
  }

  let remoteRemoved = false
  if (account.encryptedApiKey && account.webhookEndpointId) {
    try {
      const apiKey = decrypt(account.encryptedApiKey)
      const status = await deletePaddleNotificationSetting(
        apiKey,
        account.webhookEndpointId
      )

      if (status === 404 || (status >= 200 && status < 300)) {
        remoteRemoved = true
      } else if (status !== 401 && status !== 403) {
        throw new AppError({
          error: "PADDLE_DELETE_FAILED",
          toast: "Could not remove the webhook from Paddle. Please try again.",
          status: 502,
        })
      }
    } catch (err) {
      if (err instanceof AppError) throw err
      // decrypt failure: fall through and remove local record
    }
  }

  await db
    .delete(organizationPaddleAccount)
    .where(eq(organizationPaddleAccount.orgId, orgId))

  return NextResponse.json({
    ok: true,
    toast: remoteRemoved
      ? "Paddle disconnected and the webhook was removed."
      : "Paddle disconnected. If a webhook still exists in Paddle, remove it under Developer Tools → Notifications.",
  })
})
