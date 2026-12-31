"use client"

import React, { useState, useMemo } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import {
  ArrowLeftRight,
  BarChart3,
  Globe,
  Layers,
  Link as LinkIcon,
  Lock,
  MailQuestion,
  MousePointerClick,
  Palette,
  Settings,
  TicketPercent,
  Users,
  Wallet,
} from "lucide-react"
import { Form } from "@/components/ui/form"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
} from "@/components/ui/sidebar"
import { Avatar } from "@/components/arc/avatar/avatar"
import CreateCompany from "@/components/pages/Create-Company"
import { DropdownInput } from "@/components/ui-custom/DropDownInput"
import { useSwitchOrg } from "@/hooks/useSwitchOrg"
import { useOrg } from "@/hooks/useOrg"
import { useOrgLogo } from "@/hooks/useOrgLogo"
import { OrganizationData } from "@/lib/types/organization/profileTypes"
import { AppDialog } from "@/components/ui-custom/AppDialog"
import { PlanInfo } from "@/lib/types/organization/planInfo"
import { usePaddlePortal } from "@/hooks/usePaddlePortal"
import { usePolarPortal } from "@/hooks/usePolarPortal"
import { handlePlanRedirect } from "@/util/HandlePlanRedirect"
import { OrgHeader } from "@/components/ui-custom/OrgHeader"
import { useCloseSidebarOnNavigation } from "@/hooks/useCloseSidebarOnNavigation"
import { SystemUpdate } from "@/components/ui-custom/SystemUpdate"
import { SidebarHelp } from "@/components/ui-custom/SidebarHelp"
import { UserLicense } from "@/lib/server/organization/getLicense"
import { useAccess } from "@/hooks/useAccess"
import { licenseSchema } from "@/lib/schema/licenseSchema"
import { useAppMutation } from "@/hooks/useAppMutation"
import {
  activateLicense,
  deactivateLicense,
} from "@/app/(organization)/organization/[orgId]/dashboard/action"
import { InputField } from "@/components/Auth/FormFields"
import { SidebarBilling } from "@/components/ui-custom/Sidebar/SidebarBilling"
import { SidebarDiscord } from "@/components/ui-custom/Sidebar/SidebarDiscord"
import { SidebarChangelog } from "@/components/ui-custom/Sidebar/SidebarChangelog"
import styles from "@/components/pages/Dashboard/org-dashboard.module.css"

type Props = {
  orgId?: string
  plan: PlanInfo
  orgs: { id: string; name: string; logoUrl?: string | null }[]
  UserData: OrganizationData | null
  updateInfo?: { isNewer: boolean; latestVersion: string; url: string } | null
  license: UserLicense | null
}

const OrganizationDashboardSidebar = ({
  orgId,
  plan,
  orgs,
  UserData,
  updateInfo,
  license,
}: Props) => {
  const pathname = usePathname()
  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"
  useCloseSidebarOnNavigation()

  const form = useForm<z.infer<typeof licenseSchema>>({
    resolver: zodResolver(licenseSchema),
    defaultValues: { licenseKey: "" },
  })
  const { canAccessPro, canAccessUltimate } = useAccess()

  const checkLockedStatus = (title: string) => {
    if (isSelfHosted) {
      if (["Teams", "Coupons"].includes(title)) return !canAccessUltimate
      if (["Customization", "Dashboard"].includes(title)) return !canAccessPro
    }
    return false
  }

  const isPremium = isSelfHosted
    ? !!((license?.isPro || license?.isUltimate) && !!license?.activationId)
    : plan.plan === "PRO" || plan.plan === "ULTIMATE"

  const isUltimate = isSelfHosted
    ? !!(license?.isUltimate && !!license?.activationId)
    : plan.plan === "ULTIMATE"

  const { mutate: switchOrg, isPending } = useSwitchOrg()
  const { org } = useOrg(orgId, false)
  const { logoUrl } = useOrgLogo(org?.logoUrl)

  const navigationGroups = useMemo(
    () => [
      {
        label: "Activity",
        items: [
          {
            title: "Dashboard",
            url: `/organization/${orgId}/dashboard/analytics`,
            icon: BarChart3,
          },
          {
            title: "Affiliates",
            url: `/organization/${orgId}/dashboard/affiliates`,
            icon: LinkIcon,
          },
          {
            title: "Payouts",
            url: `/organization/${orgId}/dashboard/payout`,
            icon: Wallet,
          },
        ],
      },
      {
        label: "Promotion",
        items: [
          {
            title: "Coupons",
            url: `/organization/${orgId}/dashboard/coupons`,
            icon: TicketPercent,
          },
          {
            title: "Referrals",
            url: `/organization/${orgId}/dashboard/referrals`,
            icon: MousePointerClick,
          },
        ],
      },
      ...(plan.plan === "PRO" || plan.plan === "ULTIMATE"
        ? [
            {
              label: "Organization",
              items: [
                {
                  title: "Teams",
                  url: `/organization/${orgId}/dashboard/teams`,
                  icon: Users,
                },
              ],
            },
          ]
        : []),
      {
        label: "Configuration",
        items: [
          {
            title: "Integration",
            url: `/organization/${orgId}/dashboard/integration`,
            icon: Layers,
          },
          {
            title: "Customization",
            url: `/organization/${orgId}/dashboard/customization`,
            icon: Palette,
          },
          {
            title: "Domains",
            url: `/organization/${orgId}/dashboard/manageDomains`,
            icon: Globe,
          },
          {
            title: "Migration",
            url: `/organization/${orgId}/dashboard/migration`,
            icon: ArrowLeftRight,
          },
          {
            title: "Settings",
            url: `/organization/${orgId}/dashboard/settings`,
            icon: Settings,
          },
          ...(!isSelfHosted
            ? [
                {
                  title: "Support",
                  url: `/organization/${orgId}/dashboard/supportEmail`,
                  icon: MailQuestion,
                },
              ]
            : []),
        ],
      },
    ],
    [orgId, plan.plan, isSelfHosted]
  )

  const [dialogOpen, setDialogOpen] = useState(false)
  const [selectOpen, setSelectOpen] = useState(false)
  const [licenseModalOpen, setLicenseModalOpen] = useState(false)
  const [dialogMode, setDialogMode] = useState<
    "create" | "upgrade" | "expired"
  >("create")
  const router = useRouter()
  const { openPortal: openPaddlePortal } = usePaddlePortal(orgId)
  const { openPortal: openPolarPortal } = usePolarPortal(orgId)
  const openPortal =
    plan.provider === "polar" ? openPolarPortal : openPaddlePortal

  const activateMutation = useAppMutation(
    (values: z.infer<typeof licenseSchema>) =>
      activateLicense(orgId!, values.licenseKey),
    {
      onSuccess: () => {
        setLicenseModalOpen(false)
        form.reset()
        router.refresh()
      },
    }
  )

  const deactivateMutation = useAppMutation(
    () => {
      if (!license?.activationId) return Promise.reject("No activation ID")
      return deactivateLicense(orgId!, license.activationId)
    },
    { onSuccess: () => router.refresh() }
  )

  const currentOrg = orgs?.find((o) => o.id === orgId)
  const canCreate =
    isSelfHosted ||
    plan.plan === "ULTIMATE" ||
    (plan.plan === "PRO" && orgs.length < 1)

  const handleClick = () => {
    setSelectOpen(false)
    if (plan.plan === "FREE") {
      setDialogMode("upgrade")
      setDialogOpen(true)
      return
    }
    if (
      plan.type === "EXPIRED" &&
      (plan.plan === "PRO" || plan.plan === "ULTIMATE")
    ) {
      setDialogMode("expired")
      setDialogOpen(true)
      return
    }
    if (!canCreate) {
      setDialogMode("upgrade")
      setDialogOpen(true)
      return
    }
    setDialogMode("create")
    setDialogOpen(true)
  }

  const getUpgradeText = (planInfo: PlanInfo) => {
    if (planInfo.plan === "FREE") return "Upgrade or purchase"
    if (planInfo.type === "EXPIRED") return "Renew subscription"
    if (planInfo.type === "PURCHASE" && planInfo.plan === "PRO") {
      return planInfo.isAppSumo ? "Upgrade on AppSumo" : "Purchase Ultimate"
    }
    if (planInfo.type === "SUBSCRIPTION" && planInfo.plan === "PRO") {
      return "Upgrade"
    }
    return "OK"
  }

  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <div className={styles.sidebarHeaderInner}>
          <OrgHeader affiliate={false} isPreview={false} noRedirect sidebar />
          <DropdownInput
            label=""
            value={currentOrg?.id ?? ""}
            options={orgs.map((o) => ({
              label: o.name,
              value: o.id,
              logoUrl: o.id === orgId ? logoUrl : o.logoUrl,
            }))}
            placeholder="No org"
            width="w-44"
            onChange={(val) => switchOrg(val)}
            disabled={orgs.length === 0 || isPending}
            includeFooter
            onFooterClick={handleClick}
            selectOpen={selectOpen}
            setSelectOpen={(v) => !dialogOpen && setSelectOpen(v)}
          />
          <AppDialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            affiliate={false}
            title={
              dialogMode === "upgrade"
                ? "Upgrade required"
                : dialogMode === "expired"
                  ? "Plan expired"
                  : undefined
            }
            description={
              dialogMode === "upgrade"
                ? plan.plan === "FREE"
                  ? "Upgrade or purchase a plan to create a new organization."
                  : plan.isAppSumo
                    ? "Upgrade your AppSumo license tier to create more companies."
                    : plan.type === "PURCHASE"
                      ? "Purchase the Ultimate bundle to create a new company."
                      : "Upgrade to Ultimate to create a new company."
                : dialogMode === "expired"
                  ? `Your ${plan.plan} plan has expired. Renew to continue accessing premium features.`
                  : undefined
            }
            confirmText={
              dialogMode === "upgrade"
                ? getUpgradeText(plan)
                : dialogMode === "expired"
                  ? "Renew now"
                  : "OK"
            }
            onConfirm={
              dialogMode === "upgrade" || dialogMode === "expired"
                ? () => {
                    setDialogOpen(false)
                    if (plan.isAppSumo) {
                      window.open(
                        "https://appsumo.com/products/refearnapp",
                        "_blank"
                      )
                    } else {
                      setTimeout(() => handlePlanRedirect(orgId!, router), 150)
                    }
                  }
                : undefined
            }
            showFooter={dialogMode === "upgrade" || dialogMode === "expired"}
          >
            {dialogMode === "create" && (
              <div className="h-full overflow-y-auto max-h-[60vh]">
                <CreateCompany mode="add" embed />
              </div>
            )}
          </AppDialog>
        </div>
      </SidebarHeader>

      <SidebarContent className="py-1">
        {navigationGroups.map((group) => (
          <SidebarGroup key={group.label} className="py-1.5">
            <div className={styles.sidebarGroupLabel}>{group.label}</div>
            <nav className={styles.navList} aria-label={group.label}>
              {group.items.map((item) => {
                const Icon = item.icon
                const locked = checkLockedStatus(item.title)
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
                    {locked && (
                      <Lock
                        size={14}
                        strokeWidth={1.75}
                        className={styles.navLock}
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                )
              })}
            </nav>
          </SidebarGroup>
        ))}

        <SidebarGroup className="mt-auto border-t border-[var(--border-subtle)] pt-3">
          <div className={styles.sidebarGroupLabel}>Account and support</div>
          <div className="px-3 space-y-3">
            <SidebarDiscord
              orgId={orgId!}
              isPremium={isPremium}
              isUltimate={isUltimate}
            />
            <SidebarBilling
              orgId={orgId!}
              isSelfHosted={isSelfHosted}
              plan={plan}
              license={license}
              onOpenLicenseModal={() => setLicenseModalOpen(true)}
              onDeactivateLicense={() => deactivateMutation.mutate(undefined)}
              isDeactivating={deactivateMutation.isPending}
              onOpenPortal={openPortal}
            />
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
        <AppDialog
          open={licenseModalOpen}
          onOpenChange={setLicenseModalOpen}
          title="Activate license"
          description="Enter your license key to activate or update premium features."
          confirmText={
            activateMutation.isPending ? "Activating..." : "Activate"
          }
          confirmLoading={activateMutation.isPending}
          onConfirm={form.handleSubmit((values) =>
            activateMutation.mutate(values)
          )}
          confirmDisabled={activateMutation.isPending}
          affiliate={false}
        >
          <Form {...form}>
            <form className="space-y-4">
              <InputField
                control={form.control}
                name="licenseKey"
                label="License key"
                placeholder="XXXX-XXXX-XXXX-XXXX"
                type="text"
                affiliate={false}
              />
            </form>
          </Form>
        </AppDialog>

        <Link
          href={`/organization/${orgId}/dashboard/profile`}
          className={styles.sidebarFooterCard}
        >
          <Avatar name={UserData?.name || "Owner"} size="sm" />
          <span className={styles.profileCopy}>
            <span className={styles.profileName}>
              {UserData?.name || "Account"}
            </span>
            <span className={styles.profileEmail}>{UserData?.email}</span>
          </span>
        </Link>
      </SidebarFooter>
    </Sidebar>
  )
}

export default OrganizationDashboardSidebar
