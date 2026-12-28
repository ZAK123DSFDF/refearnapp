import { GENERATED_AFFILIATE_ROUTE_PREFIXES } from "@/lib/constants/reservedBrandedPrefixes.generated"

export const DEFAULT_BRANDED_LINK_PREFIX = "go"

// 1–30 chars: lowercase letters, numbers, hyphens (cannot start or end with a hyphen)
export const BRANDED_LINK_PREFIX_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/

// Non-folder / sibling / system / worker / marketing prefixes
export const SYSTEM_RESERVED_BRANDED_LINK_PREFIXES = [
  "unknown", // sibling of affiliate/[orgId]
  "api",
  "_next",
  "_astro",
  "static",
  "assets",
  "public",
  "favicon",
  "robots",
  "sitemap",
  "404",
  "500",
  "affiliate",
  "organization",
  "teams",
  "stripeerrorpage",
  "stripesuccesspage",
  "simulator",
  "health",
  "track",
  "track-signup",
  "org",
  "blog",
  "docs",
  "tools",
  "terms",
  "privacy-policy",
  "refund-policy",
  "contact",
  "alternative",
  "www",
  "admin",
] as const

export const RESERVED_BRANDED_LINK_PREFIXES = new Set<string>([
  ...GENERATED_AFFILIATE_ROUTE_PREFIXES,
  ...SYSTEM_RESERVED_BRANDED_LINK_PREFIXES,
])

export function normalizeBrandedLinkPrefix(raw: string): string {
  return raw
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase()
}

export function validateBrandedLinkPrefix(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const value = normalizeBrandedLinkPrefix(raw)

  if (!value) {
    return { ok: false, error: "Prefix is required." }
  }

  if (value.includes("/")) {
    return {
      ok: false,
      error: "Prefix must be a single path segment (no slashes).",
    }
  }

  if (!BRANDED_LINK_PREFIX_REGEX.test(value)) {
    return {
      ok: false,
      error:
        "Use 1–30 lowercase letters, numbers, or hyphens (cannot start or end with a hyphen).",
    }
  }

  if (RESERVED_BRANDED_LINK_PREFIXES.has(value)) {
    return {
      ok: false,
      error: `"/${value}/" is reserved for portal routes. Please choose another prefix.`,
    }
  }

  return { ok: true, value }
}

function stripProtocol(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "")
}

export function buildAffiliateReferralUrl({
  websiteUrl,
  referralParam,
  code,
  brandedLinksEnabled,
  brandedLinkPrefix,
  primaryDomain,
}: {
  websiteUrl: string
  referralParam?: string | null
  code: string
  brandedLinksEnabled?: boolean
  brandedLinkPrefix?: string | null
  primaryDomain?: string | null
}): string {
  const cleanPrefix = brandedLinkPrefix
    ? normalizeBrandedLinkPrefix(brandedLinkPrefix)
    : DEFAULT_BRANDED_LINK_PREFIX

  if (brandedLinksEnabled && primaryDomain && cleanPrefix) {
    const cleanDomain = stripProtocol(primaryDomain)
    return `https://${cleanDomain}/${cleanPrefix}/${code}`
  }

  const cleanWebsite = stripProtocol(websiteUrl)
  const param = referralParam || "ref"
  return `https://${cleanWebsite}?${param}=${code}`
}

export function buildRedirectTargetUrl({
  websiteUrl,
  referralParam,
  code,
  incomingSearchParams,
}: {
  websiteUrl: string
  referralParam?: string | null
  code: string
  incomingSearchParams?: URLSearchParams
}): string {
  const cleanWebsite = stripProtocol(websiteUrl)
  const param = referralParam || "ref"
  const target = new URL(`https://${cleanWebsite}`)

  // Preserve incoming params (e.g. utm_source, utm_campaign) without overriding the referral param
  if (incomingSearchParams) {
    incomingSearchParams.forEach((value, key) => {
      if (key !== param) {
        target.searchParams.append(key, value)
      }
    })
  }

  target.searchParams.set(param, code)
  return target.toString()
}
