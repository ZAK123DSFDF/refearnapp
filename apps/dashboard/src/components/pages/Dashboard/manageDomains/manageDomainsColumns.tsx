"use client"

import { ColumnDef } from "@tanstack/react-table"
import {
  ArrowRightLeft,
  Power,
  PowerOff,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { DomainRow } from "@/lib/types/organization/domainRow"
import { TableActionPopover } from "@/components/ui-custom/TableActionPopover"
import styles from "@/components/ui-custom/ui-chunk1.module.css"

export const manageDomainsColumns = ({
  onToggleActive,
  onMakePrimary,
  onToggleRedirect,
  onDelete,
  onVerifyDns,
}: {
  onToggleActive: (id: string, isActive: boolean, domainName: string) => void
  onMakePrimary: (id: string, domainName: string) => void
  onToggleRedirect: (
    id: string,
    isRedirect: boolean,
    domainName: string
  ) => void
  onDelete: (id: string, domainName: string) => void
  onVerifyDns: (id: string) => void
}): ColumnDef<DomainRow>[] => [
  {
    accessorKey: "domainName",
    header: "Domain",
    cell: ({ row }) => (
      <span style={{ fontWeight: 500, fontSize: "var(--text-sm)" }}>
        {row.original.domainName}
      </span>
    ),
  },
  {
    accessorKey: "dnsStatus",
    header: "DNS",
    cell: ({ row }) => {
      const { dnsStatus, isVerified } = row.original
      if (!isVerified && dnsStatus === "Pending") {
        return (
          <Badge tone="neutral" size="sm">
            Pending
          </Badge>
        )
      }
      if (!isVerified && dnsStatus === "Failed") {
        return (
          <Badge tone="danger" size="sm">
            Failed
          </Badge>
        )
      }
      if (isVerified && dnsStatus === "Verified") {
        return (
          <Badge tone="success" size="sm">
            Valid
          </Badge>
        )
      }
      return (
        <Badge tone="warning" size="sm">
          Broken
        </Badge>
      )
    },
  },
  {
    accessorKey: "isActive",
    header: "Status",
    cell: ({ row }) => (
      <Badge tone={row.original.isActive ? "info" : "neutral"} size="sm">
        {row.original.isActive ? "Active" : "Inactive"}
      </Badge>
    ),
  },
  {
    id: "role",
    header: "Role",
    cell: ({ row }) => {
      const { isPrimary, isRedirect } = row.original
      if (isPrimary) {
        return (
          <Badge tone="warning" size="sm">
            Primary
          </Badge>
        )
      }
      if (isRedirect) {
        return (
          <Badge tone="info" size="sm">
            Redirect
          </Badge>
        )
      }
      return (
        <Badge variant="outline" tone="neutral" size="sm">
          Secondary
        </Badge>
      )
    },
  },
  {
    id: "actions",
    header: "Actions",
    cell: ({ row }) => {
      const {
        id,
        type,
        isActive,
        isPrimary,
        isRedirect,
        dnsStatus,
        isVerified,
        domainName,
      } = row.original

      const isCustom = type === "CUSTOM_DOMAIN" || type === "CUSTOM_SUBDOMAIN"
      const canDelete = !isPrimary && (isCustom || type === "DEFAULT")
      const canActivate = isVerified && dnsStatus === "Verified"

      if (isPrimary) {
        return (
          <Badge tone="warning" size="sm">
            Primary domain
          </Badge>
        )
      }

      return (
        <TableActionPopover label={`Actions for ${domainName}`}>
          {canActivate && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={`${styles.menuItem} ${
                isActive ? styles.menuItemWarn : styles.menuItemSuccess
              }`}
              onClick={() => onToggleActive(id, isActive, domainName)}
            >
              {isActive ? (
                <>
                  <PowerOff size={14} strokeWidth={1.75} aria-hidden="true" />
                  Deactivate
                </>
              ) : (
                <>
                  <Power size={14} strokeWidth={1.75} aria-hidden="true" />
                  Activate
                </>
              )}
            </Button>
          )}

          {isCustom && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={styles.menuItem}
              onClick={() => onVerifyDns(id)}
            >
              <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
              Verify DNS
            </Button>
          )}

          {isActive && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={styles.menuItem}
              onClick={() => onMakePrimary(id, domainName)}
            >
              <Star size={14} strokeWidth={1.75} aria-hidden="true" />
              Make primary
            </Button>
          )}

          {isActive && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={styles.menuItem}
              onClick={() => onToggleRedirect(id, isRedirect, domainName)}
            >
              <ArrowRightLeft size={14} strokeWidth={1.75} aria-hidden="true" />
              {isRedirect ? "Disable redirect" : "Enable redirect"}
            </Button>
          )}

          {canDelete && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={`${styles.menuItem} ${styles.menuItemDanger}`}
              onClick={() => onDelete(id, domainName)}
            >
              <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
              Delete domain
            </Button>
          )}
        </TableActionPopover>
      )
    },
  },
]
