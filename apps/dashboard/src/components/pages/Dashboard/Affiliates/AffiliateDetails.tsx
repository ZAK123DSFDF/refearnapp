"use client"

import React from "react"
import { Globe, Mail, MessageSquare, Share2 } from "lucide-react"
import { Avatar } from "@/components/arc/avatar/avatar"
import { Badge } from "@/components/arc/badge/badge"
import styles from "@/components/ui-custom/ui-chunk1.module.css"

interface AffiliateDetailsProps {
  data: any
}

function InfoItem({
  icon: Icon,
  label,
  value,
  isLink = false,
}: {
  icon: React.ElementType
  label: string
  value?: string | null
  isLink?: boolean
}) {
  return (
    <div className={styles.detailItem}>
      <div className={styles.detailLabel}>
        <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>{label}</span>
      </div>
      {isLink && value ? (
        <a
          href={value.startsWith("http") ? value : `https://${value}`}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.detailLink}
        >
          {value}
        </a>
      ) : (
        <p className={styles.detailValue}>{value || "Not provided"}</p>
      )}
    </div>
  )
}

export const AffiliateDetails: React.FC<AffiliateDetailsProps> = ({ data }) => {
  return (
    <div className={styles.detailStack}>
      <div className={styles.detailHead}>
        <Avatar name={data.name || data.email || "Affiliate"} size="lg" />
        <div style={{ minWidth: 0 }}>
          <h3 className={styles.detailName}>{data.name}</h3>
          <p className={styles.detailEmail}>{data.email}</p>
        </div>
      </div>

      <div className={styles.detailGrid}>
        <InfoItem icon={Mail} label="Contact email" value={data.email} />
        <InfoItem
          icon={Globe}
          label="Website or blog"
          value={data.websiteUrl}
          isLink
        />
        <InfoItem
          icon={Share2}
          label="Social handle"
          value={data.socialHandle}
        />
      </div>

      <div className={styles.dialogSection}>
        <div className={styles.detailLabel}>
          <MessageSquare size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Promotion strategy</span>
        </div>

        <div className={styles.detailGroup}>
          <div className={styles.dialogSection}>
            <span className={styles.sectionHint}>Preferred channels</span>
            <div className={styles.detailBadgeRow}>
              {data.promotionMethods?.length ? (
                data.promotionMethods.map((method: string) => (
                  <Badge key={method} tone="neutral" size="sm">
                    {method.replace(/_/g, " ")}
                  </Badge>
                ))
              ) : (
                <span className={styles.sectionHint}>No channels selected</span>
              )}
            </div>
          </div>

          <div className={styles.detailDivider} />

          <div className={styles.dialogSection}>
            <span className={styles.sectionHint}>Detailed plan</span>
            <p className={styles.detailPlan}>
              {data.promotionDetails ||
                "No written promotion plan provided yet."}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
