export function normalizeEmail(email: string | null | undefined): string {
  if (!email) return ""
  const trimmed = email.trim().toLowerCase()
  const atIndex = trimmed.lastIndexOf("@")
  if (atIndex === -1) return trimmed

  let local = trimmed.slice(0, atIndex)
  let domain = trimmed.slice(atIndex + 1)

  if (domain === "googlemail.com") {
    domain = "gmail.com"
  }

  // Strip +alias tags
  const plusIndex = local.indexOf("+")
  if (plusIndex !== -1) {
    local = local.slice(0, plusIndex)
  }

  // Gmail ignores dots in local part
  if (domain === "gmail.com") {
    local = local.replace(/\./g, "")
  }

  return `${local}@${domain}`
}
