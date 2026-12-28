import fs from "node:fs"
import { NextRequest } from "next/server"
import { describe, it, expect, vi } from "vitest"
import { eq } from "drizzle-orm"

// Mock next/cache because updateSettings calls revalidatePath outside a Next request store
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}))

import { db } from "@/db/drizzle"
import { affiliateLink, organization, websiteDomain } from "@/db/schema"
import {
  buildAffiliateReferralUrl,
  buildRedirectTargetUrl,
  DEFAULT_BRANDED_LINK_PREFIX,
  normalizeBrandedLinkPrefix,
  RESERVED_BRANDED_LINK_PREFIXES,
  validateBrandedLinkPrefix,
} from "@/lib/constants/brandedLinks"
import { GENERATED_AFFILIATE_ROUTE_PREFIXES } from "@/lib/constants/reservedBrandedPrefixes.generated"
import {
  AFFILIATE_APP_ROOT,
  collectAffiliateRouteSegments,
  GENERATED_PREFIXES_FILE,
  renderGeneratedPrefixesFile,
} from "@/scripts/generate-reserved-prefixes"
import { orgSettingsSchema } from "@/lib/schema/orgSettingSchema"
import { updateSettings } from "@/lib/organizationAction/UpdateSettings"
import { createFullUrl } from "@/lib/server/affiliate/createFullUrl"
import { getAffiliateLinksWithStatsAction } from "@/lib/server/affiliate/getAffiliateLinksWithStats"
import { getAffiliatesWithStatsAction } from "@/lib/server/affiliate/getAffiliatesWithStats"
import { getPrimaryActiveDomain } from "@/lib/server/organization/getOrgBaseUrl"
import { proxy } from "@/proxy"
import { fakeRedis } from "../setup/fakeRedis"
import {
  createAffiliate,
  createLink,
  createTestOrg,
  uid,
} from "../helpers/factories"

async function addDomain(
  orgId: string,
  domainName: string,
  overrides: Partial<typeof websiteDomain.$inferInsert> = {}
) {
  const [row] = await db
    .insert(websiteDomain)
    .values({
      orgId,
      domainName,
      type: "CUSTOM_SUBDOMAIN",
      isPrimary: true,
      isActive: true,
      isRedirect: false,
      isVerified: true,
      dnsStatus: "Verified",
      ...overrides,
    })
    .returning()
  return row
}

async function callProxy(host: string, pathAndSearch: string) {
  const req = new NextRequest(`http://localhost:3000${pathAndSearch}`, {
    headers: { "x-forwarded-host": host },
  })
  return proxy(req)
}

async function getOrgRow(orgId: string) {
  const [row] = await db
    .select()
    .from(organization)
    .where(eq(organization.id, orgId))
  return row
}

describe("reservedBrandedPrefixes.generated.ts", () => {
  it("matches every top-level route segment under src/app/affiliate/[orgId]", () => {
    const discovered = collectAffiliateRouteSegments(AFFILIATE_APP_ROOT)
    const generated = [...GENERATED_AFFILIATE_ROUTE_PREFIXES].sort()

    expect(
      generated,
      `Out of sync with src/app/affiliate/[orgId]. Run: pnpm --filter @repo/dashboard generate:prefixes`
    ).toEqual(discovered)

    const diskContent = fs
      .readFileSync(GENERATED_PREFIXES_FILE, "utf8")
      .replace(/\r\n/g, "\n")
    expect(diskContent).toBe(renderGeneratedPrefixesFile(discovered))
    expect(diskContent).toBe(renderGeneratedPrefixesFile(discovered))

    for (const seg of discovered) {
      expect(RESERVED_BRANDED_LINK_PREFIXES.has(seg)).toBe(true)
    }
  })
})

describe("brandedLinks pure helpers & schema", () => {
  it("normalizes prefixes cleanly", () => {
    expect(normalizeBrandedLinkPrefix("  /Go/ ")).toBe("go")
    expect(normalizeBrandedLinkPrefix("///Partners///")).toBe("partners")
    expect(normalizeBrandedLinkPrefix("REF")).toBe("ref")
  })

  it("accepts valid prefixes and rejects invalid or reserved ones", () => {
    expect(validateBrandedLinkPrefix("go")).toEqual({ ok: true, value: "go" })
    expect(validateBrandedLinkPrefix("/r/")).toEqual({ ok: true, value: "r" })
    expect(validateBrandedLinkPrefix("my-partners-1")).toEqual({
      ok: true,
      value: "my-partners-1",
    })

    expect(validateBrandedLinkPrefix("").ok).toBe(false)
    expect(validateBrandedLinkPrefix("a/b").ok).toBe(false)
    expect(validateBrandedLinkPrefix("-go").ok).toBe(false)
    expect(validateBrandedLinkPrefix("go-").ok).toBe(false)
    expect(validateBrandedLinkPrefix("a".repeat(31)).ok).toBe(false)
    expect(validateBrandedLinkPrefix("go_link").ok).toBe(false)

    // Reserved affiliate + system routes
    for (const reserved of [
      "login",
      "signup",
      "dashboard",
      "checkEmail",
      "api",
      "unknown",
    ]) {
      const res = validateBrandedLinkPrefix(reserved)
      expect(res.ok, `Expected "${reserved}" to be rejected`).toBe(false)
    }
  })

  it("orgSettingsSchema validates and normalizes brandedLinkPrefix using Zod v4 custom issue", () => {
    const base = {
      id: "org_1",
      name: "Acme",
      websiteUrl: "acme.test",
      logoUrl: null,
      description: "",
      openGraphUrl: null,
      supportEmail: "",
      referralParam: "ref" as const,
      cookieLifetimeValue: "30",
      cookieLifetimeUnit: "day" as const,
      commissionType: "PERCENTAGE" as const,
      commissionValue: "20",
      commissionDurationValue: "1",
      commissionDurationUnit: "month" as const,
      currency: "USD" as const,
      attributionModel: "LAST_CLICK" as const,
    }

    const okParsed = orgSettingsSchema.parse({
      ...base,
      brandedLinksEnabled: true,
      brandedLinkPrefix: " /Partners/ ",
    })
    expect(okParsed.brandedLinkPrefix).toBe("partners")
    expect(okParsed.brandedLinksEnabled).toBe(true)

    const defaultParsed = orgSettingsSchema.parse(base)
    expect(defaultParsed.brandedLinksEnabled).toBe(false)
    expect(defaultParsed.brandedLinkPrefix).toBe(DEFAULT_BRANDED_LINK_PREFIX)

    const bad = orgSettingsSchema.safeParse({
      ...base,
      brandedLinksEnabled: true,
      brandedLinkPrefix: "dashboard",
    })
    expect(bad.success).toBe(false)
  })

  it("builds branded vs direct referral URLs correctly", () => {
    expect(
      buildAffiliateReferralUrl({
        websiteUrl: "https://saas.test/",
        referralParam: "via",
        code: "AbC123",
        brandedLinksEnabled: true,
        brandedLinkPrefix: "/go/",
        primaryDomain: "https://partners.saas.test/",
      })
    ).toBe("https://partners.saas.test/go/AbC123")

    // Falls back to direct link when disabled or primaryDomain is missing
    expect(
      buildAffiliateReferralUrl({
        websiteUrl: "saas.test",
        referralParam: "via",
        code: "AbC123",
        brandedLinksEnabled: false,
        brandedLinkPrefix: "go",
        primaryDomain: "partners.saas.test",
      })
    ).toBe("https://saas.test?via=AbC123")

    expect(
      buildAffiliateReferralUrl({
        websiteUrl: "saas.test",
        referralParam: "fpr",
        code: "AbC123",
        brandedLinksEnabled: true,
        brandedLinkPrefix: "go",
        primaryDomain: null,
      })
    ).toBe("https://saas.test?fpr=AbC123")
  })

  it("buildRedirectTargetUrl preserves utm params and websiteUrl subpath without overriding referralParam", () => {
    const incoming = new URLSearchParams(
      "utm_source=tiktok&utm_campaign=launch&via=spoofed"
    )
    const target = buildRedirectTargetUrl({
      websiteUrl: "https://saas.test/pricing",
      referralParam: "via",
      code: "SaRaH9",
      incomingSearchParams: incoming,
    })

    const url = new URL(target)
    expect(url.origin + url.pathname).toBe("https://saas.test/pricing")
    expect(url.searchParams.get("via")).toBe("SaRaH9")
    expect(url.searchParams.get("utm_source")).toBe("tiktok")
    expect(url.searchParams.get("utm_campaign")).toBe("launch")
  })
})

describe("updateSettings branded link state machine (real Postgres)", () => {
  it("defaults existing/DB-inserted orgs to opt-out (false, 'go', [])", async () => {
    const { org } = await createTestOrg()
    expect(org.brandedLinksEnabled).toBe(false)
    expect(org.brandedLinkPrefix).toBe("go")
    expect(org.brandedLinkPreviousPrefixes).toEqual([])
  })

  it("tracks previous prefixes across rename, rename-back, disable, and re-enable", async () => {
    const { org } = await createTestOrg()

    // Unrelated update does not touch previousPrefixes
    await updateSettings({ id: org.id, name: "Renamed Org" })
    expect((await getOrgRow(org.id)).brandedLinkPreviousPrefixes).toEqual([])

    // Enable with default "go"
    await updateSettings({
      id: org.id,
      brandedLinksEnabled: true,
      brandedLinkPrefix: "go",
    })
    let row = await getOrgRow(org.id)
    expect(row.brandedLinksEnabled).toBe(true)
    expect(row.brandedLinkPrefix).toBe("go")
    expect(row.brandedLinkPreviousPrefixes).toEqual([])

    // Rename "go" -> "partners" (archives "go")
    await updateSettings({ id: org.id, brandedLinkPrefix: "/Partners/" })
    row = await getOrgRow(org.id)
    expect(row.brandedLinkPrefix).toBe("partners")
    expect(row.brandedLinkPreviousPrefixes).toEqual(["go"])

    // Rename "partners" -> "r" (archives both)
    await updateSettings({ id: org.id, brandedLinkPrefix: "r" })
    row = await getOrgRow(org.id)
    expect(row.brandedLinkPrefix).toBe("r")
    expect(new Set(row.brandedLinkPreviousPrefixes)).toEqual(
      new Set(["go", "partners"])
    )

    // Rename back "r" -> "go" ("go" removed from previous, "r" archived)
    await updateSettings({ id: org.id, brandedLinkPrefix: "go" })
    row = await getOrgRow(org.id)
    expect(row.brandedLinkPrefix).toBe("go")
    expect(new Set(row.brandedLinkPreviousPrefixes)).toEqual(
      new Set(["partners", "r"])
    )

    // Disable branded links (archives active "go" so live links keep redirecting)
    await updateSettings({ id: org.id, brandedLinksEnabled: false })
    row = await getOrgRow(org.id)
    expect(row.brandedLinksEnabled).toBe(false)
    expect(new Set(row.brandedLinkPreviousPrefixes)).toEqual(
      new Set(["partners", "r", "go"])
    )

    // Re-enable with "go" ("go" becomes active again, removed from previous)
    await updateSettings({ id: org.id, brandedLinksEnabled: true })
    row = await getOrgRow(org.id)
    expect(row.brandedLinksEnabled).toBe(true)
    expect(row.brandedLinkPrefix).toBe("go")
    expect(new Set(row.brandedLinkPreviousPrefixes)).toEqual(
      new Set(["partners", "r"])
    )
  })

  it("rejects reserved prefix in updateSettings without mutating DB", async () => {
    const { org } = await createTestOrg({
      brandedLinksEnabled: true,
      brandedLinkPrefix: "go",
    })

    await expect(
      updateSettings({ id: org.id, brandedLinkPrefix: "login" })
    ).rejects.toMatchObject({ status: 400 })

    const row = await getOrgRow(org.id)
    expect(row.brandedLinkPrefix).toBe("go")
    expect(row.brandedLinkPreviousPrefixes).toEqual([])
  })
})

describe("proxy.ts branded link redirects (real Postgres)", () => {
  it("302-redirects active, trailing-slash, mixed-case, and previous prefixes with utm preservation and no-store", async () => {
    const { org } = await createTestOrg({
      websiteUrl: "saas.test/pricing",
      referralParam: "via",
      brandedLinksEnabled: true,
      brandedLinkPrefix: "partners",
      brandedLinkPreviousPrefixes: ["go"],
    })
    const host = `aff-${uid()}.example.com`
    await addDomain(org.id, host, { type: "CUSTOM_SUBDOMAIN" })

    const aff = await createAffiliate(org.id)
    const mixedCode = `aB${uid()}Z`
    await db.insert(affiliateLink).values({
      id: mixedCode,
      affiliateId: aff.id,
      organizationId: org.id,
    })

    // Active prefix + UTM params + mixed-case nanoid code
    const res1 = await callProxy(
      host,
      `/partners/${mixedCode}?utm_source=tiktok&utm_medium=bio`
    )
    expect(res1.status).toBe(302)
    expect(res1.headers.get("cache-control")).toBe("no-store")
    const loc1 = new URL(res1.headers.get("location")!)
    expect(loc1.origin + loc1.pathname).toBe("https://saas.test/pricing")
    expect(loc1.searchParams.get("via")).toBe(mixedCode)
    expect(loc1.searchParams.get("utm_source")).toBe("tiktok")
    expect(loc1.searchParams.get("utm_medium")).toBe("bio")

    // Previous prefix + trailing slash
    const res2 = await callProxy(host, `/go/${mixedCode}/`)
    expect(res2.status).toBe(302)
    expect(new URL(res2.headers.get("location")!).searchParams.get("via")).toBe(
      mixedCode
    )
  })

  it("works on DEFAULT platform subdomains and keeps previous prefixes redirecting even when disabled", async () => {
    const { org } = await createTestOrg({
      websiteUrl: "default-org.test",
      referralParam: "ref",
      brandedLinksEnabled: false,
      brandedLinkPrefix: "go",
      brandedLinkPreviousPrefixes: ["go"],
    })
    const host = `sub-${uid()}.refearnapp.test`
    await addDomain(org.id, host, { type: "DEFAULT" })

    const aff = await createAffiliate(org.id)
    const link = await createLink(org.id, aff.id)

    const res = await callProxy(host, `/go/${link.id}`)
    expect(res.status).toBe(302)
    expect(res.headers.get("location")).toBe(
      `https://default-org.test/?ref=${link.id}`
    )
  })

  it("returns 404 for unknown slug, cross-org link, disabled org with no history, and inactive domain", async () => {
    const { org: orgA } = await createTestOrg({
      brandedLinksEnabled: true,
      brandedLinkPrefix: "go",
    })
    const hostA = `a-${uid()}.example.com`
    await addDomain(orgA.id, hostA)

    const { org: orgB } = await createTestOrg({
      brandedLinksEnabled: false,
      brandedLinkPrefix: "go",
      brandedLinkPreviousPrefixes: [],
    })
    const hostB = `b-${uid()}.example.com`
    await addDomain(orgB.id, hostB)
    const affB = await createAffiliate(orgB.id)
    const linkB = await createLink(orgB.id, affB.id)

    // Unknown slug on orgA
    const unknownRes = await callProxy(hostA, "/go/does-not-exist")
    expect(unknownRes.headers.get("x-middleware-rewrite")).toMatch(/\/404$/)

    // Cross-org isolation: orgB's link on orgA's domain -> 404
    const crossOrgRes = await callProxy(hostA, `/go/${linkB.id}`)
    expect(crossOrgRes.headers.get("x-middleware-rewrite")).toMatch(/\/404$/)

    // Disabled org with empty previousPrefixes -> does NOT redirect (rewrites to portal 404)
    const disabledRes = await callProxy(hostB, `/go/${linkB.id}`)
    expect(disabledRes.headers.get("x-middleware-rewrite")).toContain(
      `/affiliate/${orgB.id}/go/${linkB.id}`
    )

    // Inactive domain -> 404
    const inactiveHost = `inactive-${uid()}.example.com`
    await addDomain(orgA.id, inactiveHost, {
      isPrimary: false,
      isActive: false,
    })
    const inactiveRes = await callProxy(inactiveHost, "/go/anything")
    expect(inactiveRes.headers.get("x-middleware-rewrite")).toMatch(/\/404$/)
  })

  it("still rewrites portal routes and 308-redirects secondary domains preserving branded link paths", async () => {
    const { org } = await createTestOrg({
      brandedLinksEnabled: true,
      brandedLinkPrefix: "go",
    })
    const primaryHost = `primary-${uid()}.example.com`
    const secondaryHost = `old-${uid()}.example.com`
    await addDomain(org.id, primaryHost, { isPrimary: true, isActive: true })
    await addDomain(org.id, secondaryHost, {
      isPrimary: false,
      isActive: true,
      isRedirect: true,
    })

    // Portal routes rewrite cleanly
    const loginRes = await callProxy(primaryHost, "/login")
    expect(loginRes.headers.get("x-middleware-rewrite")).toContain(
      `/affiliate/${org.id}/login`
    )
    expect(loginRes.headers.get("x-current-host")).toBe(primaryHost)

    const dashRes = await callProxy(primaryHost, "/dashboard/links")
    expect(dashRes.headers.get("x-middleware-rewrite")).toContain(
      `/affiliate/${org.id}/dashboard/links`
    )

    // Secondary domain preserves /go/slug?utm_source=x in 308 redirect
    const redirRes = await callProxy(secondaryHost, "/go/mycode?utm_source=x")
    expect(redirRes.status).toBe(308)
    expect(redirRes.headers.get("location")).toBe(
      `https://${primaryHost}/go/mycode?utm_source=x`
    )
  })
})

describe("getPrimaryActiveDomain, createFullUrl & link stats queries", () => {
  it("getPrimaryActiveDomain returns active primary domain or null", async () => {
    const { org } = await createTestOrg()
    expect(await getPrimaryActiveDomain(org.id)).toBeNull()

    const host = `p-${uid()}.example.com`
    await addDomain(org.id, host, { isPrimary: true, isActive: true })
    expect(await getPrimaryActiveDomain(org.id)).toBe(host)
  })

  it("createFullUrl returns branded URL when enabled while keeping Redis metadata unchanged", async () => {
    const { org } = await createTestOrg({
      websiteUrl: "https://product.test",
      referralParam: "via",
      brandedLinksEnabled: true,
      brandedLinkPrefix: "go",
    })
    const host = `go-${uid()}.example.com`
    await addDomain(org.id, host)
    const aff = await createAffiliate(org.id)

    const { fullUrl } = await createFullUrl({ id: aff.id, orgId: org.id })
    expect(fullUrl.startsWith(`https://${host}/go/`)).toBe(true)

    const code = new URL(fullUrl).pathname.split("/").pop()!
    const rawRedis = await fakeRedis.get(`ref:${code}`)
    expect(rawRedis).toBeTruthy()
    expect(JSON.parse(rawRedis!)).toMatchObject({
      orgId: org.id,
      websiteUrl: "product.test",
      referralParam: "via",
    })
  })

  it("getAffiliateLinksWithStatsAction & getAffiliatesWithStatsAction reflect branded toggle", async () => {
    const { org } = await createTestOrg({
      websiteUrl: "stats.test",
      referralParam: "aff",
      brandedLinksEnabled: true,
      brandedLinkPrefix: "r",
    })
    const host = `partners-${uid()}.example.com`
    await addDomain(org.id, host)
    const aff = await createAffiliate(org.id)
    const link = await createLink(org.id, aff.id)

    const affLinksOn = await getAffiliateLinksWithStatsAction({
      id: aff.id,
      orgId: org.id,
    })
    expect(affLinksOn[0].fullUrl).toBe(`https://${host}/r/${link.id}`)

    const orgAffsOn = await getAffiliatesWithStatsAction(org.id)
    expect(orgAffsOn[0].links).toEqual([`https://${host}/r/${link.id}`])

    // Toggle OFF -> reverts to direct query URL in both queries
    await updateSettings({ id: org.id, brandedLinksEnabled: false })

    const affLinksOff = await getAffiliateLinksWithStatsAction({
      id: aff.id,
      orgId: org.id,
    })
    expect(affLinksOff[0].fullUrl).toBe(`https://stats.test?aff=${link.id}`)

    const orgAffsOff = await getAffiliatesWithStatsAction(org.id)
    expect(orgAffsOff[0].links).toEqual([`https://stats.test?aff=${link.id}`])
  })
})
