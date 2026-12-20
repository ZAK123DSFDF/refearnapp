"use server"

import { user, account } from "@/db/schema"
import { db } from "@/db/drizzle"
import * as bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import { sendVerificationEmail } from "@/lib/verificationEmail"
import { customAlphabet } from "nanoid"
import { MutationData } from "@/lib/types/organization/response"
import { handleAction } from "@/lib/handleAction"
import { AppError } from "@/lib/exceptions"
import { restrictSelfHostedSignup } from "@/lib/server/organization/selfHostedGuards"
import { headers } from "next/headers"
import { getClientIp } from "@/lib/server/fraud/getClientIp"
import { isDisposableEmail } from "@/lib/server/fraud/isDisposableEmail"
import { verifyTurnstile } from "@/lib/server/fraud/verifyTurnstile"

type CreateUserPayload = {
  name: string
  email: string
  password: string
}

// Generate 6-digit numeric ID for providerAccountId
const generateCredentialsAccountId = customAlphabet("0123456789", 6)

export const SignupServer = async ({
  name,
  email,
  password,
  transactionId,
  polarCheckoutId,
  turnstileToken,
}: CreateUserPayload & {
  transactionId?: string
  polarCheckoutId?: string
  turnstileToken?: string
}): Promise<MutationData> => {
  return handleAction("Signup Server", async () => {
    await restrictSelfHostedSignup(false)
    if (!email || !password || !name) {
      throw new AppError({
        status: 400,
        error: "Missing required fields.",
        toast: "Please fill in all required fields.",
        fields: {
          email: !email ? "Email is required" : "",
          password: !password ? "Password is required" : "",
          name: !name ? "Name is required" : "",
        },
      })
    }

    const headerList = await headers()
    const ip = getClientIp(headerList)

    // 1. Verify Cloudflare Turnstile
    const turnstile = await verifyTurnstile(turnstileToken, ip)
    if (!turnstile.ok) {
      throw new AppError({
        status: 400,
        error: "TURNSTILE_FAILED",
        toast: "Captcha verification failed. Please try again.",
      })
    }

    const normalizedEmail = email.trim().toLowerCase()

    // 2. Block disposable emails
    if (isDisposableEmail(normalizedEmail)) {
      throw new AppError({
        status: 400,
        error: "DISPOSABLE_EMAIL",
        toast: "Disposable email addresses are not allowed.",
        fields: { email: "Please use a permanent email address" },
      })
    }

    const existingUser = await db.query.user.findFirst({
      where: (u, { eq }) => eq(u.email, normalizedEmail),
    })

    const hashedPassword = await bcrypt.hash(password, 10)

    if (existingUser) {
      // Check if credentials account already exists
      const existingAcc = await db.query.account.findFirst({
        where: (a, { and, eq }) =>
          and(eq(a.userId, existingUser.id), eq(a.provider, "credentials")),
      })

      if (existingAcc) {
        throw new AppError({
          status: 409,
          error: "User already exists.",
          toast: "This email is already registered",
          data: existingUser.email,
          fields: { email: "Email already in use" },
        })
      }

      // Create new credentials account for existing user
      await db.insert(account).values({
        userId: existingUser.id,
        provider: "credentials",
        providerAccountId: generateCredentialsAccountId(),
        password: hashedPassword,
      })

      const existingOrgs = await db.query.organization.findMany({
        where: (o, { eq }) => eq(o.userId, existingUser.id),
      })
      const orgIds = existingOrgs.map((o) => o.id)
      const token = jwt.sign(
        {
          id: existingUser.id,
          email: existingUser.email,
          role: existingUser.role,
          type: existingUser.type,
          orgIds,
          activeOrgId: orgIds[0] || null,
          transactionId: transactionId || null,
          polarCheckoutId: polarCheckoutId || null,
        },
        process.env.SECRET_KEY as string,
        { expiresIn: "15m" }
      )

      const verifyUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/verify-signup?organizationToken=${token}`
      await sendVerificationEmail(existingUser.email, verifyUrl, "signup")
      return {
        ok: true,
        toast: "Verification email sent",
        redirectUrl: `/checkEmail?email=${encodeURIComponent(existingUser.email)}`,
      }
    }

    // Create new user + credentials account
    const [newUser] = await db
      .insert(user)
      .values({
        name,
        email: normalizedEmail,
        type: "ORGANIZATION",
        role: "OWNER",
      })
      .returning()

    if (!newUser) {
      throw new AppError({
        status: 500,
        error: "User creation failed.",
        toast: "Something went wrong while creating user.",
      })
    }

    await db.insert(account).values({
      userId: newUser.id,
      provider: "credentials",
      providerAccountId: generateCredentialsAccountId(),
      password: hashedPassword,
    })

    const token = jwt.sign(
      {
        id: newUser.id,
        email: newUser.email,
        role: newUser.role,
        type: newUser.type,
        transactionId: transactionId || null,
        polarCheckoutId: polarCheckoutId || null,
      },
      process.env.SECRET_KEY as string,
      { expiresIn: "15m" }
    )

    const verifyUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/verify-signup?organizationToken=${token}`
    await sendVerificationEmail(newUser.email, verifyUrl, "signup")
    return {
      ok: true,
      toast: "Verification email sent",
      redirectUrl: `/checkEmail?email=${encodeURIComponent(newUser.email)}`,
    }
  })
}
