"use client"

import React, { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BarChart3,
  Link as LinkIcon,
  MousePointerClick,
  Ticket,
  Wallet,
} from "lucide-react"
import { useAtomValue } from "jotai"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar"
import { Avatar } from "@/components/arc/avatar/avatar"
import { Badge } from "@/components/arc/badge/badge"
import { AffiliateData } from "@/lib/types/organization/profileTypes"
import { sidebarCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import { useAffiliatePath } from "@/hooks/useUrl"
import { OrgHeader } from "@/components/ui-custom/OrgHeader"
import { SidebarCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/SidebarCustomizationOptions"
import { useCloseSidebarOnNavigation } from "@/hooks/useCloseSidebarOnNavigation"
import { showNotificationAtom } from "@/store/ShowNotificationAtom"
import { useAccess } from "@/hooks/useAccess"
import styles from "@/components/pages/AffiliateDashboard/affiliate-dashboard.module.css"

type Props = {
  orgId: string
  isPreview?: boolean
  onSelectPage?: (page: string) => void
  currentPage?: string
  affiliate: boolean
  AffiliateData?: AffiliateData | null
  unseenCouponsCount?: number
}

const AffiliateDashboardSidebar = ({
  orgId,
  isPreview = false,
  onSelectPage,
  currentPage,
  affiliate,
  AffiliateData,
  unseenCouponsCount = 0,
}: Props) => {
  const pathname = usePathname()
  useCloseSidebarOnNavigation()
  const { getPath } = useAffiliatePath(orgId)
  const { canAccessUltimate } = useAccess()
  const showNotification = useAtomValue(showNotificationAtom)
  const displayBadgeCount = isPreview
    ? showNotification
      ? 3
      : 0
    : unseenCouponsCount

  const items = [
    {
      title: "Dashboard",
      key: "dashboard",
      url: getPath("dashboard/analytics"),
      icon: BarChart3,
    },
    {
      title: "Links",
      key: "links",
      url: getPath("dashboard/links"),
      icon: LinkIcon,
    },
    {
      title: "Referrals",
      key: "referrals",
      url: getPath("dashboard/referrals"),
      icon: MousePointerClick,
    },
    ...(canAccessUltimate
      ? [
          {
            title: "Coupons",
            key: "coupons",
            url: getPath("dashboard/coupons"),
            icon: Ticket,
            badge: displayBadgeCount > 0 ? displayBadgeCount : null,
          },
        ]
      : []),
    {
      title: "Payments",
      key: "payment",
      url: getPath("dashboard/payment"),
      icon: Wallet,
    },
  ]

  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const custom = useAtomValue(sidebarCustomizationAtom)
  const sidebarBg = (affiliate && custom.sideBarBackgroundColor) || undefined

  return (
    <Sidebar className={isPreview ? "relative h-full" : ""}>
      <SidebarHeader
        className="p-4"
        style={{ backgroundColor: sidebarBg }}
      >
        <div className={styles.sidebarHead}>
          <OrgHeader
            orgId={orgId}
            affiliate={affiliate}
            isPreview={isPreview}
            sidebar
          />
          {isPreview && <SidebarCustomizationOptions triggerSize="w-6 h-6" />}
        </div>
      </SidebarHeader>

      <SidebarContent
        className="px-3 py-2"
        style={{ backgroundColor: sidebarBg }}
      >
        <nav className={styles.navList} aria-label="Affiliate navigation">
          {items.map((item) => {
            const Icon = item.icon
            const isActive = isPreview
              ? currentPage === item.key
              : pathname === item.url
            const isHovered = hoveredKey === item.key

            const itemStyle = affiliate
              ? {
                  backgroundColor: isActive
                    ? custom.sideBarActiveNavigationBackgroundColor ||
                      undefined
                    : isHovered
                      ? custom.sideBarHoverNavigationBackgroundColor ||
                        undefined
                      : undefined,
                  color: isActive
                    ? custom.sideBarActiveNavigationTextColor || undefined
                    : isHovered
                      ? custom.sideBarHoverNavigationTextColor || undefined
                      : custom.sideBarInActiveNavigationTextColor || undefined,
                }
              : undefined

            const inner = (
              <>
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{item.title}</span>
                {item.badge ? (
                  <Badge tone="danger" size="sm" className={styles.navBadge}>
                    {item.badge}
                  </Badge>
                ) : null}
              </>
            )

            const className = `${styles.navItem} ${isActive ? styles.navItemActive : ""}`

            if (isPreview) {
              return (
                <button
                  key={item.key}
                  type="button"
                  className={className}
                  style={itemStyle}
                  aria-current={isActive ? "page" : undefined}
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => onSelectPage?.(item.key)}
                >
                  {inner}
                </button>
              )
            }

            return (
              <Link
                key={item.key}
                href={item.url}
                className={className}
                style={itemStyle}
                aria-current={isActive ? "page" : undefined}
                onMouseEnter={() => setHoveredKey(item.key)}
                onMouseLeave={() => setHoveredKey(null)}
              >
                {inner}
              </Link>
            )
          })}
        </nav>
      </SidebarContent>

      <SidebarFooter
        className="p-3 border-t border-[var(--border-subtle)]"
        style={{ backgroundColor: sidebarBg }}
      >
        {isPreview ? (
          <button
            type="button"
            className={styles.profileCard}
            onClick={() => onSelectPage?.("profile")}
            style={{
              backgroundColor:
                (affiliate && custom.sideBarProfileBackgroundColor) ||
                undefined,
            }}
          >
            <Avatar name="Jane Doe" size="sm" />
            <span className={styles.profileCopy}>
              <span
                className={styles.profileName}
                style={{
                  color:
                    (affiliate && custom.sideBarProfileTextPrimaryColor) ||
                    undefined,
                }}
              >
                Jane Doe
              </span>
              <span
                className={styles.profileEmail}
                style={{
                  color:
                    (affiliate && custom.sideBarProfileTextSecondaryColor) ||
                    undefined,
                }}
              >
                jane@example.com
              </span>
            </span>
          </button>
        ) : (
          <Link
            href={getPath("dashboard/profile")}
            className={styles.profileCard}
            style={{
              backgroundColor:
                (affiliate && custom.sideBarProfileBackgroundColor) ||
                undefined,
            }}
          >
            <Avatar name={AffiliateData?.name || "Affiliate"} size="sm" />
            <span className={styles.profileCopy}>
              <span
                className={styles.profileName}
                style={{
                  color:
                    (affiliate && custom.sideBarProfileTextPrimaryColor) ||
                    undefined,
                }}
              >
                {AffiliateData?.name || "Account"}
              </span>
              <span
                className={styles.profileEmail}
                style={{
                  color:
                    (affiliate && custom.sideBarProfileTextSecondaryColor) ||
                    undefined,
                }}
              >
                {AffiliateData?.email}
              </span>
            </span>
          </Link>
        )}
      </SidebarFooter>
    </Sidebar>
  )
}

export default AffiliateDashboardSidebar
