import "server-only"
import { AppError } from "@/lib/exceptions"

export function getWebhookBaseUrl(): string {
  const baseUrl = (
    process.env.WEBHOOK_BASE_URL || process.env.NEXT_PUBLIC_BASE_URL
  )?.replace(/\/+$/, "")

  if (!baseUrl) {
    throw new AppError({
      error: "BASE_URL_NOT_CONFIGURED",
      toast: "WEBHOOK_BASE_URL or NEXT_PUBLIC_BASE_URL must be configured",
      status: 500,
    })
  }

  return baseUrl
}
