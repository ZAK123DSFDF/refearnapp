"use client"

import Link from "next/link"
import { useOrg } from "@/hooks/useOrg"
import { LogoUpload } from "@/components/ui-custom/LogoUpload"
import { ThemeCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ThemeCustomizationOptions"
import { useAtomValue } from "jotai"
import { themeCustomizationAtom } from "@/store/AuthCustomizationAtom"
import { useOrgLogo } from "@/hooks/useOrgLogo"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import MyCustomIcon from "@/components/ui-custom/MyCustomIcon"
import styles from "@/components/Auth/auth.module.css"

interface OrgHeaderProps {
  orgId?: string
  affiliate: boolean
  isPreview: boolean
  sidebar?: boolean
  noRedirect?: boolean
}

export function OrgHeader({
  orgId,
  affiliate,
  isPreview,
  sidebar,
  noRedirect,
}: OrgHeaderProps) {
  const { org, isLoading: orgLoading } = useOrg(orgId, affiliate)
  const { logoUrl, setLogoUrl } = useOrgLogo(org?.logoUrl)
  const { headerColor } = useAtomValue(themeCustomizationAtom)

  if (affiliate && !orgId) {
    console.warn("Affiliate mode requires a valid orgId.")
    return null
  }

  const brandContent = (
    <span className={styles.brand}>
      <span
        aria-hidden="true"
        style={{
          display: "grid",
          placeItems: "center",
          width: 30,
          height: 30,
          flex: "none",
          borderRadius: 10,
          backgroundImage: "linear-gradient(135deg, #4f8bff, #5b3df5)",
        }}
      >
        <MyCustomIcon width={22} height={22} />
      </span>
      <span
        className={`${styles.brandName} ${sidebar ? styles.brandNameSidebar : ""}`}
        style={sidebar ? { fontSize: "1.3rem", fontWeight: 700 } : undefined}
      >
        Refearn<span className={styles.brandAccent}>App</span>
      </span>
    </span>
  )

  if (affiliate || isPreview) {
    if (orgLoading) {
      return (
        <div className={styles.brandSkeleton}>
          <Skeleton avatar lines={1} label="Loading organization" />
        </div>
      )
    }

    return (
      <div className={styles.brand}>
        <LogoUpload
          value={logoUrl}
          onChange={setLogoUrl}
          affiliate={affiliate}
          orgId={orgId}
          orgName={org?.name}
          mode="avatar"
        />

        <span
          className={`${styles.brandName} ${sidebar ? styles.brandNameSidebar : ""}`}
          style={{ color: (affiliate && headerColor) || undefined }}
        >
          {org?.name || "RefearnApp"}
        </span>

        {isPreview && (
          <ThemeCustomizationOptions
            name="headerColor"
            showLabel={false}
            buttonSize="w-4 h-4"
          />
        )}
      </div>
    )
  }

  if (noRedirect) {
    return <div>{brandContent}</div>
  }

  return (
    <Link href="/" className={styles.brand}>
      {brandContent}
    </Link>
  )
}
