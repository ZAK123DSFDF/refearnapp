import { resolve4, resolveCname } from "node:dns/promises"
import { db } from "@/db/drizzle"
import { websiteDomain } from "@/db/schema"
import { and, eq } from "drizzle-orm"
import {
  getVercelDomainConfig,
  verifyDomainOnVercel,
} from "@/lib/server/internal/manageVercelDomain"
import { AppError } from "@/lib/exceptions"

function normalizeDomain(value: string): string {
  return value.trim().toLowerCase().replace(/\.$/, "")
}

async function verifySelfHostedDns(
  domainName: string,
  type: "DEFAULT" | "CUSTOM_DOMAIN" | "CUSTOM_SUBDOMAIN"
): Promise<{ verified: boolean; reason?: string }> {
  if (process.env.SELF_HOSTED_SKIP_DNS_CHECK === "true") {
    return { verified: true }
  }

  if (type === "DEFAULT") {
    return { verified: true }
  }

  const expectedIp = (
    process.env.VPS_IP ||
    process.env.NEXT_PUBLIC_VPS_IP ||
    ""
  ).trim()
  const expectedCname = normalizeDomain(
    process.env.CNAME_TARGET ||
      process.env.NEXT_PUBLIC_CNAME_TARGET ||
      process.env.NEXT_PUBLIC_APP_DOMAIN ||
      ""
  )

  const checkARecord = async (): Promise<boolean> => {
    if (!expectedIp) return false
    try {
      const ips = await resolve4(domainName)
      return ips.includes(expectedIp)
    } catch {
      return false
    }
  }

  if (type === "CUSTOM_DOMAIN") {
    if (!expectedIp) {
      throw new AppError({
        ok: false,
        toast: "Server misconfiguration: NEXT_PUBLIC_VPS_IP is not set.",
      })
    }
    const ok = await checkARecord()
    return ok
      ? { verified: true }
      : {
          verified: false,
          reason: `Expected A record pointing to ${expectedIp}.`,
        }
  }

  // CUSTOM_SUBDOMAIN: check CNAME first, then fall back to A record (e.g. flattened CNAME)
  try {
    const cnames = (await resolveCname(domainName)).map(normalizeDomain)
    if (expectedCname && cnames.includes(expectedCname)) {
      return { verified: true }
    }
  } catch {
    // No CNAME found — fall through to A record check
  }

  if (await checkARecord()) {
    return { verified: true }
  }

  return {
    verified: false,
    reason: `Expected CNAME pointing to ${expectedCname || "your app domain"}${
      expectedIp ? ` (or A record to ${expectedIp})` : ""
    }.`,
  }
}

export async function verifyDomainDnsAction({
  orgId,
  domainId,
}: {
  orgId: string
  domainId: string
}) {
  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"
  let isFullyActive = false
  let failureReason: string | undefined

  const [domain] = await db
    .select({
      domainName: websiteDomain.domainName,
      type: websiteDomain.type,
    })
    .from(websiteDomain)
    .where(and(eq(websiteDomain.id, domainId), eq(websiteDomain.orgId, orgId)))
    .limit(1)

  if (!domain) {
    throw new AppError({ ok: false, toast: "Domain not found" })
  }

  if (isSelfHosted) {
    const result = await verifySelfHostedDns(domain.domainName, domain.type)
    isFullyActive = result.verified
    failureReason = result.reason
  } else {
    const verifyData = (await verifyDomainOnVercel(domain.domainName)) as any
    const configData = (await getVercelDomainConfig(domain.domainName)) as any
    isFullyActive = verifyData.verified && !configData.misconfigured
  }

  await db
    .update(websiteDomain)
    .set({
      isVerified: isFullyActive,
      dnsStatus: isFullyActive ? "Verified" : "Pending",
      isActive: isFullyActive,
      updatedAt: new Date(),
    })
    .where(and(eq(websiteDomain.id, domainId), eq(websiteDomain.orgId, orgId)))

  if (!isFullyActive) {
    throw new AppError({
      ok: false,
      toast:
        failureReason ??
        "DNS records not yet detected. This can take up to 48 hours.",
    })
  }
}
