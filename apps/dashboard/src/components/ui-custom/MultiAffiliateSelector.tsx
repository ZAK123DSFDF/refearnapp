"use client"

import { useEffect, useState } from "react"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import { Checkbox } from "@/components/arc/checkbox/checkbox"
import { SearchField } from "@/components/arc/search-field/search-field"
import { api } from "@/lib/apiClient"
import { useAppQuery } from "@/hooks/useAppQuery"
import styles from "./AffiliateDialogs.module.css"

export function MultiAffiliateSelector({
  orgId,
  selectedIds,
  onSelectionChange,
  isTeam = false,
}: {
  orgId: string
  selectedIds: string[]
  onSelectionChange: (ids: string[]) => void
  isTeam?: boolean
}) {
  const [search, setSearch] = useState("")
  const [offset, setOffset] = useState(1)
  const [affiliates, setAffiliates] = useState<any[]>([])

  const { data, isPending } = useAppQuery(
    ["affiliate-broadcast-lookup", orgId, offset, search],
    (id, query) => api.organization.affiliateLookup([id, query]),
    [
      orgId,
      {
        offset,
        search: search || undefined,
        context: isTeam ? "team" : "admin",
      },
    ] as const,
    { enabled: !!orgId }
  )

  useEffect(() => {
    if (data?.rows) {
      setAffiliates((prev) =>
        offset === 1 ? data.rows : [...prev, ...data.rows]
      )
    }
  }, [data, offset])

  const toggleAffiliate = (id: string) => {
    onSelectionChange(
      selectedIds.includes(id)
        ? selectedIds.filter((i) => i !== id)
        : [...selectedIds, id]
    )
  }

  const toggleAllVisible = () => {
    const visible = affiliates.map((a) => a.id)
    const allSelected = visible.every((id) => selectedIds.includes(id))
    onSelectionChange(
      allSelected
        ? selectedIds.filter((id) => !visible.includes(id))
        : Array.from(new Set([...selectedIds, ...visible]))
    )
  }

  return (
    <div className={styles.picker}>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <SearchField
            label="Search affiliates"
            placeholder="Search name or email"
            value={search}
            onValueChange={(value) => {
              setSearch(value)
              setOffset(1)
            }}
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={toggleAllVisible}
        >
          Select page
        </Button>
        {selectedIds.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onSelectionChange([])}
          >
            Clear
          </Button>
        )}
      </div>

      <div className={styles.list}>
        {affiliates.map((a) => (
          <div key={a.id} className={styles.item}>
            <Checkbox
              id={`selector-${a.id}`}
              checked={selectedIds.includes(a.id)}
              onCheckedChange={() => toggleAffiliate(a.id)}
              label={a.name}
              description={a.email}
            />
          </div>
        ))}

        {!isPending && affiliates.length === 0 && (
          <p className={styles.empty}>No affiliates found.</p>
        )}

        {(isPending || data?.hasNext) && (
          <div className={styles.more}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={isPending}
              onClick={() => setOffset((p) => p + 1)}
            >
              View more affiliates
            </Button>
          </div>
        )}
      </div>

      <div>
        <Badge tone={selectedIds.length === 0 ? "neutral" : "info"} dot>
          {selectedIds.length === 0
            ? "Sending to all active affiliates"
            : `${selectedIds.length} selected`}
        </Badge>
      </div>
    </div>
  )
}
