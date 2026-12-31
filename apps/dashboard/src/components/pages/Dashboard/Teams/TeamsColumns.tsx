"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { Power, PowerOff, Trash2 } from "lucide-react"
import { TeamRow } from "@/lib/types/internal/teamsRow"

export const TeamsColumns = ({
  onToggle,
  onDelete,
}: {
  onToggle: (id: string, isActive: boolean) => void
  onDelete: (id: string) => void
}): ColumnDef<TeamRow>[] => [
  {
    accessorKey: "email",
    header: "Team email",
    cell: ({ row }) => (
      <div className="font-medium text-sm">{row.getValue("email")}</div>
    ),
  },
  {
    accessorKey: "isActive",
    header: "Status",
    cell: ({ row }) => {
      const isActive = row.getValue("isActive") as boolean
      return (
        <Badge tone={isActive ? "success" : "neutral"} size="sm">
          {isActive ? "Active" : "Inactive"}
        </Badge>
      )
    },
  },
  {
    id: "actions",
    header: "Actions",
    cell: ({ row }) => {
      const { id, isActive } = row.original

      return (
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onToggle(id, isActive)}
          >
            {isActive ? (
              <>
                <PowerOff className="w-4 h-4" /> Deactivate
              </>
            ) : (
              <>
                <Power className="w-4 h-4" /> Activate
              </>
            )}
          </Button>

          <Button variant="danger" size="sm" onClick={() => onDelete(id)}>
            <Trash2 className="w-4 h-4" /> Delete
          </Button>
        </div>
      )
    },
  },
]
