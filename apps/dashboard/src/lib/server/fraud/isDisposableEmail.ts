import disposableDomains from "disposable-email-domains"

const disposableSet = new Set(
  (disposableDomains as string[]).map((d) => d.trim().toLowerCase())
)

export function isDisposableEmail(email: string): boolean {
  const trimmed = email.trim().toLowerCase()
  const atIndex = trimmed.lastIndexOf("@")
  if (atIndex === -1) return false

  const domain = trimmed.slice(atIndex + 1)
  if (!domain || !domain.includes(".")) return false

  // Check exact domain and parent domains (e.g. sub.mailinator.com -> mailinator.com)
  const parts = domain.split(".")
  for (let i = 0; i < parts.length - 1; i++) {
    const candidate = parts.slice(i).join(".")
    if (disposableSet.has(candidate)) {
      return true
    }
  }

  return false
}
