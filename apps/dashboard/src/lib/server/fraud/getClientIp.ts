export function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null
  const first = raw.split(",")[0]?.trim()
  if (!first || first === "unknown") return null
  // Strip IPv4-mapped IPv6 prefix
  return first.replace(/^::ffff:/i, "")
}

export function getClientIp(headerList: {
  get(name: string): string | null
}): string | null {
  return (
    normalizeIp(headerList.get("cf-connecting-ip")) ??
    normalizeIp(headerList.get("x-forwarded-for")) ??
    normalizeIp(headerList.get("x-real-ip")) ??
    null
  )
}

/**
 * Matches exact IPv4/IPv6 addresses, or matching IPv6 /64 prefix
 * (first 4 colon-separated groups for expanded/standard addresses).
 */
export function ipsMatch(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const ipA = normalizeIp(a)
  const ipB = normalizeIp(b)
  if (!ipA || !ipB) return false
  if (ipA.toLowerCase() === ipB.toLowerCase()) return true

  // Basic IPv6 /64 prefix comparison
  if (ipA.includes(":") && ipB.includes(":")) {
    const partsA = ipA.toLowerCase().split(":").slice(0, 4).join(":")
    const partsB = ipB.toLowerCase().split(":").slice(0, 4).join(":")
    if (partsA && partsA === partsB) return true
  }

  return false
}
