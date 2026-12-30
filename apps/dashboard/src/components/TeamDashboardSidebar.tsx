"use client"

import React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BarChart3,
  Globe,
  Layers,
  Link as LinkIcon,
  MailQuestion,
  MousePointerClick,
  Palette,
  Settings,
  TicketPercent,
  Wallet,
} from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
} from "@/components/ui/sidebar"
import { Avatar } from "@/components/arc/avatar/avatar"
import { TeamData } from "@/lib/types/organization/profileTypes"
import { useCloseSidebarOnNavigation } from "@/hooks/useCloseSidebarOnNavigation"
import { OrgHeader } from "@/components/ui-custom/OrgHeader"
import { SidebarHelp } from "@/components/ui-custom/SidebarHelp"
import { SystemUpdate } from "@/components/ui-custom/SystemUpdate"
import { SidebarChangelog } from "@/components/ui-custom/Sidebar/SidebarChangelog"
import styles from "@/components/pages/Dashboard/org-dashboard.module.css"

type Props = {
  orgId?: string
  TeamData: TeamData | null
  orgName?: string
  updateInfo?: { isNewer: boolean; latestVersion: string; url: string } | null
}

const TeamDashboardSidebar = ({
  orgId,
  TeamData,
  orgName,
  updateInfo,
}: Props) => {
  const pathname = usePathname()
  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"
  useCloseSidebarOnNavigation()

  const navigationGroups = [
    {
      label: "Activity",
      items: [
        {
          title: "Dashboard",
          url: `/organization/${orgId}/teams/dashboard/analytics`,
          icon: BarChart3,
        },
        {
          title: "Affiliates",
          url: `/organization/${orgId}/teams/dashboard/affiliates`,
          icon: LinkIcon,
        },
        {
          title: "Payouts",
          url: `/organization/${orgId}/teams/dashboard/payout`,
          icon: Wallet,
        },
      ],
    },
    {
      label: "Promotion",
      items: [
        {
          title: "Coupons",
          url: `/organization/${orgId}/teams/dashboard/coupons`,
          icon: TicketPercent,
        },
        {
          title: "Referrals",
          url: `/organization/${orgId}/teams/dashboard/referrals`,
          icon: MousePointerClick,
        },
      ],
    },
    {
      label: "Configuration",
      items: [
        {
          title: "Integration",
          url: `/organization/${orgId}/teams/dashboard/integration`,
          icon: Layers,
        },
        {
          title: "Customization",
          url: `/organization/${orgId}/teams/dashboard/customization`,
          icon: Palette,
        },
        {
          title: "Domains",
          url: `/organization/${orgId}/teams/dashboard/manageDomains`,
          icon: Globe,
        },
        {
          title: "Settings",
          url: `/organization/${orgId}/teams/dashboard/settings`,
          icon: Settings,
        },
        ...(!isSelfHosted
          ? [
              {
                title: "Support",
                url: `/organization/${orgId}/teams/dashboard/supportEmail`,
                icon: MailQuestion,
              },
            ]
          : []),
      ],
    },
  ]

  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <div className={styles.sidebarHeaderInner}>
          <OrgHeader affiliate={false} isPreview={false} noRedirect sidebar />
          {orgName && (
            <span className={styles.sidebarOrgSubtitle}>{orgName}</span>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="py-1">
        {navigationGroups.map((group) => (
          <SidebarGroup key={group.label} className="py-1.5">
            <div className={styles.sidebarGroupLabel}>{group.label}</div>
            <nav className={styles.navList} aria-label={group.label}>
              {group.items.map((item) => {
                const Icon = item.icon
                const isActive = pathname === item.url
                return (
                  <Link
                    key={item.title}
                    href={item.url}
                    className={`${styles.navItem} ${isActive ? styles.navItemActive : ""}`}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>{item.title}</span>
                  </Link>
                )
              })}
            </nav>
          </SidebarGroup>
        ))}

        <SidebarGroup className="mt-auto border-t border-[var(--border-subtle)] pt-3">
          <div className={styles.sidebarGroupLabel}>Support and updates</div>
          <div className="px-3 space-y-3">
            <SidebarChangelog />
            <div className="flex items-center gap-2 pb-2">
              <div className="flex-1">
                <SidebarHelp />
              </div>
              <div className="flex-1">
                <SystemUpdate variant="badge" updateInfo={updateInfo} />
              </div>
            </div>
          </div>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-3 border-t border-[var(--border-subtle)]">
        <Link
          href={`/organization/${orgId}/teams/dashboard/profile`}
          className={styles.sidebarFooterCard}
        >
          <Avatar name={TeamData?.name || "Team"} size="sm" />
          <span className={styles.profileCopy}>
            <span className={styles.profileName}>{TeamData?.name || "Member"}</span>
            <span className={styles.profileEmail}>{TeamData?.email}</span>
          </span>
        </Link>
      </SidebarFooter>
    </Sidebar>
  )
}

export default TeamDashboardSidebar
