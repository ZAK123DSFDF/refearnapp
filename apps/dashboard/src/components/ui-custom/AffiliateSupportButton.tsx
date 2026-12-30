"use client"

import { Mail } from "lucide-react"
import { useAtomValue } from "jotai"
import { Button } from "@/components/arc/button/button"
import { dashboardButtonCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

export function AffiliateSupportButton({
  supportEmail,
  orgName,
  affiliateEmail,
}: {
  supportEmail?: string | null
  orgName: string
  affiliateEmail: string
}) {
  const { dashboardButtonBackgroundColor, dashboardButtonTextColor } =
    useAtomValue(dashboardButtonCustomizationAtom)

  if (!supportEmail) return null

  const handleSupportClick = () => {
    const subject = encodeURIComponent(`Support request: ${orgName} affiliate`)
    const body = encodeURIComponent(
      `Hi ${orgName} Support,\n\nI need help with...`
    )
    const domain = affiliateEmail.split("@")[1]?.toLowerCase()

    if (domain === "gmail.com" || domain === "googlemail.com") {
      window.open(
        `https://mail.google.com/mail/?view=cm&fs=1&to=${supportEmail}&su=${subject}&body=${body}`,
        "_blank"
      )
    } else if (
      domain === "outlook.com" ||
      domain === "hotmail.com" ||
      domain === "live.com"
    ) {
      window.open(
        `https://outlook.live.com/mail/0/deeplink/compose?to=${supportEmail}&subject=${subject}&body=${body}`,
        "_blank"
      )
    } else {
      window.location.href = `mailto:${supportEmail}?subject=${subject}&body=${body}`
    }
  }

  return (
    <div className={styles.supportFab}>
      <Button
        variant="secondary"
        onClick={handleSupportClick}
        aria-label="Contact support"
        style={{
          backgroundColor: dashboardButtonBackgroundColor || undefined,
          borderColor: dashboardButtonBackgroundColor || undefined,
          color: dashboardButtonTextColor || undefined,
        }}
      >
        <Mail size={16} strokeWidth={1.75} aria-hidden="true" />
        Support
      </Button>
    </div>
  )
}
