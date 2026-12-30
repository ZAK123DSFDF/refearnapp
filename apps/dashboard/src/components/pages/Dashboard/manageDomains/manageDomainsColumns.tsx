"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import {
  Power,
  PowerOff,
  Trash2,
  Star,
  ArrowRightLeft,
  ShieldCheck,
} from "lucide-react"
import { DomainRow } from "@/lib/types/organization/domainRow"
import { TableActionPopover } from "@/components/ui-custom/TableActionPopover"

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
  /* ---------------- Domain ---------------- */
  {
    accessorKey: "domainName",
    header: "Domain",
    cell: ({ row }) => (
      <div className="font-medium text-sm">{row.original.domainName}</div>
    ),
  },

  /* ---------------- DNS ---------------- */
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

  /* ---------------- Status ---------------- */
  {
    accessorKey: "isActive",
    header: "Status",
    cell: ({ row }) => {
      const { isActive } = row.original

      return (
        <Badge tone={isActive ? "info" : "neutral"} size="sm">
          {isActive ? "Active" : "Inactive"}
        </Badge>
      )
    },
  },

  /* ---------------- Role ---------------- */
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
          —
        </Badge>
      )
    },
  },

  /* ---------------- Actions ---------------- */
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

      const needsVerification = isCustom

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
        <TableActionPopover>
          {/* Activate / Deactivate */}
          {canActivate && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start gap-2"
              onClick={() => onToggleActive(id, isActive, domainName)}
            >
              {isActive ? (
                <>
                  <PowerOff className="h-4 w-4 text-orange-500" />
                  Deactivate
                </>
              ) : (
                <>
                  <Power className="h-4 w-4 text-emerald-600" />
                  Activate
                </>
              )}
            </Button>
          )}

          {/* Verify */}
          {needsVerification && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start gap-2"
              onClick={() => onVerifyDns(id)}
            >
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              Verify DNS
            </Button>
          )}

          {/* Make Primary */}
          {isActive && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start gap-2"
              onClick={() => onMakePrimary(id, domainName)}
            >
              <Star className="h-4 w-4 text-yellow-500" />
              Make Primary
            </Button>
          )}

          {/* Redirect */}
          {isActive && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start gap-2"
              onClick={() => onToggleRedirect(id, isRedirect, domainName)}
            >
              <ArrowRightLeft className="h-4 w-4 text-purple-500" />
              {isRedirect ? "Disable Redirect" : "Enable Redirect"}
            </Button>
          )}

          {/* Delete */}
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start gap-2 text-red-600 hover:text-red-700 hover:bg-red-50"
              onClick={() => onDelete(id, domainName)}
            >
              <Trash2 className="h-4 w-4" />
              Delete Domain
            </Button>
          )}
        </TableActionPopover>
      )
    },
  },
]
