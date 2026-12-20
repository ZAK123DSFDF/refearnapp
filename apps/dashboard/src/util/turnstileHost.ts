export function isTurnstileHost(host: string | null | undefined): boolean {
  if (!host) return false
  // Handle possible comma-separated x-forwarded-host and strip port
  const hostname = host.split(",")[0]?.split(":")[0]?.trim().toLowerCase()
  if (!hostname) return false

  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return true
  }

  let baseDomain = "refearnapp.com"
  try {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL
    if (baseUrl) {
      const parsed = new URL(
        baseUrl.startsWith("http") ? baseUrl : `https://${baseUrl}`
      )
      baseDomain = parsed.hostname.toLowerCase().replace(/^www\./, "")
    }
  } catch {
    // Keep default baseDomain
  }

  return hostname === baseDomain || hostname.endsWith(`.${baseDomain}`)
}
