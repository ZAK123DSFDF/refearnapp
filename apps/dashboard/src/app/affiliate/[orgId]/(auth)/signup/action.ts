"use server"

import { affiliate, affiliateAccount, organization } from "@/db/schema"
import { db } from "@/db/drizzle"
import * as bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import { sendVerificationEmail } from "@/lib/verificationEmail"
import { customAlphabet } from "nanoid"
import { getBaseUrl } from "@/lib/server/affiliate/getBaseUrl"
import { buildAffiliateUrl } from "@/util/Url"
import { MutationData } from "@/lib/types/organization/response"
import { handleAction } from "@/lib/handleAction"
import { AppError } from "@/lib/exceptions"
import { headers } from "next/headers"
import { eq } from "drizzle-orm"
import { getClientIp } from "@/lib/server/fraud/getClientIp"
import { isDisposableEmail } from "@/lib/server/fraud/isDisposableEmail"
import { verifyTurnstile } from "@/lib/server/fraud/verifyTurnstile"
import { isTurnstileHost } from "@/util/turnstileHost"

type CreateAffiliatePayload = {
  name: string
  email: string
  password: string
  organizationId: string
}

// 6-digit alphanumeric ID generator for credentials provider accounts
const generateCredentialsAccountId = customAlphabet("0123456789", 6)

export const SignupAffiliateServer = async ({
  name,
  email,
  password,
  organizationId,
  inviteToken,
  turnstileToken,
}: CreateAffiliatePayload & {
  inviteToken?: string
  turnstileToken?: string
}): Promise<MutationData> => {
  return handleAction("Signup Affiliate Server", async () => {
    if (!email || !password || !name || !organizationId) {
      throw new AppError({
        status: 400,
        error: "Missing required fields.",
        toast: "Please fill in all required fields.",
      })
    }

    const headerList = await headers()
    const ip = getClientIp(headerList) ?? "unknown"
    const requestHost =
      headerList.get("x-current-host") ||
      headerList.get("x-forwarded-host") ||
      headerList.get("host")

    // 1. Verify Cloudflare Turnstile only on default/app hosts (skip on org custom domains)
    if (isTurnstileHost(requestHost)) {
      const turnstile = await verifyTurnstile(
        turnstileToken,
        ip === "unknown" ? null : ip
      )
      if (!turnstile.ok) {
        throw new AppError({
          status: 400,
          error: "TURNSTILE_FAILED",
          toast: "Captcha verification failed. Please try again.",
        })
      }
    }

    const normalizedEmail = email.trim().toLowerCase()

    // 2. Block disposable emails (email/password signup only)
    if (isDisposableEmail(normalizedEmail)) {
      throw new AppError({
        status: 400,
        error: "DISPOSABLE_EMAIL",
        toast: "Disposable email addresses are not allowed.",
        fields: { email: "Please use a permanent email address" },
      })
    }

    const [org] = await db
      .select()
      .from(organization)
      .where(eq(organization.id, organizationId))
      .limit(1)
    if (!org) throw new AppError({ status: 404, error: "Org not found" })
    const initialStatus =
      org.programType === "application" ? "pending" : "active"
    const existingAffiliate = await db.query.affiliate.findFirst({
      where: (a, { and, eq }) =>
        and(eq(a.email, normalizedEmail), eq(a.organizationId, organizationId)),
    })

    const hashedPassword = await bcrypt.hash(password, 10)

    if (existingAffiliate) {
      // Check if they already have a credentials account
      const existingAcc = await db.query.affiliateAccount.findFirst({
        where: (aa, { and, eq }) =>
          and(
            eq(aa.affiliateId, existingAffiliate.id),
            eq(aa.provider, "credentials")
          ),
      })

      if (existingAcc) {
        throw new AppError({
          status: 409,
          error: "Affiliate already exists.",
          toast:
            "This email is already registered with credentials under this organization.",
          data: existingAffiliate.email,
          fields: { email: "Email already in use" },
        })
      }

      // Add new credentials account under existing affiliate
      await db.insert(affiliateAccount).values({
        affiliateId: existingAffiliate.id,
        provider: "credentials",
        providerAccountId: generateCredentialsAccountId(),
        password: hashedPassword,
      })

      const token = jwt.sign(
        {
          id: existingAffiliate.id,
          email: existingAffiliate.email,
          type: existingAffiliate.type,
          organizationId: existingAffiliate.organizationId,
        },
        process.env.SECRET_KEY as string,
        { expiresIn: "15m" }
      )
      const baseUrl = await getBaseUrl()
      const verifyUrl = buildAffiliateUrl({
        path: "verify-signup",
        organizationId,
        token,
        baseUrl,
      })
      const redirectUrl = buildAffiliateUrl({
        path: `checkEmail?email=${encodeURIComponent(existingAffiliate.email)}`,
        organizationId,
        baseUrl,
      })
      await sendVerificationEmail(
        existingAffiliate.email,
        verifyUrl,
        "signup",
        organizationId
      )
      return {
        ok: true,
        toast: "Verification email sent",
        redirectUrl,
      }
    }
    // Create new affiliate + credentials account
    const [newAffiliate] = await db
      .insert(affiliate)
      .values({
        name,
        email: normalizedEmail,
        type: "AFFILIATE",
        organizationId,
        status: initialStatus,
        signupIp: ip,
        acceptedTosAt: new Date(),
        appliedAt: org.programType === "application" ? new Date() : null,
      })
      .returning()

    if (!newAffiliate) {
      throw new AppError({
        status: 500,
        error: "Affiliate creation failed.",
        toast: "Something went wrong while creating affiliate.",
      })
    }

    await db.insert(affiliateAccount).values({
      affiliateId: newAffiliate.id,
      provider: "credentials",
      providerAccountId: generateCredentialsAccountId(),
      password: hashedPassword,
    })

    const token = jwt.sign(
      {
        id: newAffiliate.id,
        email: newAffiliate.email,
        type: newAffiliate.type,
        status: newAffiliate.status,
        organizationId: newAffiliate.organizationId,
        inviteToken,
      },
      process.env.SECRET_KEY as string,
      { expiresIn: "15m" }
    )
    const baseUrl = await getBaseUrl()
    const verifyUrl = buildAffiliateUrl({
      path: "verify-signup",
      organizationId,
      token,
      baseUrl,
    })
    const redirectUrl = buildAffiliateUrl({
      path: `checkEmail?email=${encodeURIComponent(newAffiliate.email)}`,
      organizationId,
      baseUrl,
      partial: true,
    })

    await sendVerificationEmail(
      newAffiliate.email,
      verifyUrl,
      "signup",
      organizationId
    )
    return {
      ok: true,
      toast: "Verification email sent",
      redirectUrl,
    }
  })
}
