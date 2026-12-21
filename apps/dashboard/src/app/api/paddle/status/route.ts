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
import { paddleFetch } from "@/lib/server/paddle/paddleApi"

export const POST = handleRoute("Get Paddle Status", async (req) => {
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
    return NextResponse.json({ ok: true, connected: false })
  }

  // Legacy manual-key connection (no API key or endpoint ID stored)
  if (!account.encryptedApiKey || !account.webhookEndpointId) {
    return NextResponse.json({
      ok: true,
      connected: true,
      legacy: true,
      tokenValid: null,
      webhookEnabled: null,
    })
  }

  const unknown = {
    ok: true,
    connected: true,
    tokenValid: null,
    webhookEnabled: null,
  }

  let apiKey: string
  try {
    apiKey = decrypt(account.encryptedApiKey)
  } catch {
    return NextResponse.json({ ...unknown, tokenValid: false })
  }

  try {
    const res = await paddleFetch(
      apiKey,
      `/notification-settings/${account.webhookEndpointId}`
    )

    // Endpoint was deleted in Paddle -> treat as disconnected
    if (res.status === 404) {
      await db
        .delete(organizationPaddleAccount)
        .where(eq(organizationPaddleAccount.orgId, orgId))
      return NextResponse.json({ ok: true, connected: false })
    }

    if (res.status === 401 || res.status === 403) {
      return NextResponse.json({ ...unknown, tokenValid: false })
    }

    if (!res.ok) return NextResponse.json(unknown)

    return NextResponse.json({
      ok: true,
      connected: true,
      tokenValid: true,
      webhookEnabled: res.data?.data?.active !== false,
    })
  } catch {
    return NextResponse.json(unknown)
  }
})
