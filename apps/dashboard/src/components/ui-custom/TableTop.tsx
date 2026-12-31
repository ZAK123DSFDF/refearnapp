"use client"

import { ReactNode, useEffect, useRef, useState } from "react"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/arc/button/button"
import { SearchField } from "@/components/arc/search-field/search-field"
import { ChevronDown, Settings2 } from "lucide-react"
import { Table as ReactTable } from "@tanstack/react-table"
import { OrderBy, OrderDir } from "@/lib/types/analytics/orderTypes"
import OrderSelect from "@/components/ui-custom/OrderSelect"
import styles from "./table-top.module.css"

type TableProps<TData, TOrder extends string> = {
  table: ReactTable<TData>
  filters: { orderBy?: TOrder; orderDir?: OrderDir; email?: string }
  onOrderChange: (orderBy?: TOrder, orderDir?: OrderDir) => void
  onEmailChange: (email: string) => void
  affiliate: boolean
  mode?: "default" | "top"
  hideOrder?: boolean
  placeholder?: string
  searchLabel?: string
  rightActions?: ReactNode
  leftActions?: ReactNode
  orderOptions?: TOrder[]
}

function formatColumnLabel(id: string) {
  const spaced = id
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
  return spaced
    ? spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase()
    : id
}

export const TableTop = <TData, TOrder extends string>({
  table,
  filters,
  onOrderChange,
  onEmailChange,
  affiliate,
  hideOrder = false,
  placeholder = "Search by email",
  searchLabel = "Search",
  rightActions,
  leftActions,
  orderOptions,
}: TableProps<TData, TOrder>) => {
  const [query, setQuery] = useState(filters.email ?? "")
  const lastSynced = useRef(filters.email ?? "")
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const incoming = filters.email ?? ""
    if (incoming !== lastSynced.current) {
      lastSynced.current = incoming
      setQuery(incoming)
    }
  }, [filters.email])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const handleSearchChange = (value: string) => {
    setQuery(value)
    if (timerRef.current) clearTimeout(timerRef.current)
    if (value === "") {
      lastSynced.current = ""
      onEmailChange("")
      return
    }
    timerRef.current = setTimeout(() => {
      lastSynced.current = value
      onEmailChange(value)
    }, 250)
  }

  return (
    <div className={styles.toolbar}>
      <div className={styles.left}>
        <div className={styles.searchSlot}>
          <SearchField
            label={searchLabel}
            value={query}
            onValueChange={handleSearchChange}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault()
                handleSearchChange("")
              }
            }}
            placeholder={placeholder}
          />
        </div>

        {leftActions && <div className={styles.actionSlot}>{leftActions}</div>}
      </div>

      <div className={styles.right}>
        {!hideOrder && (
          <div className={styles.actionSlot}>
            <OrderSelect
              value={filters}
              onChange={onOrderChange}
              affiliate={affiliate}
              options={orderOptions as OrderBy[]}
            />
          </div>
        )}

        {rightActions && <div className={styles.actionSlot}>{rightActions}</div>}

        {!affiliate && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="secondary"
                type="button"
                aria-label="Toggle columns"
              >
                <Settings2
                  size={16}
                  strokeWidth={1.75}
                  className={styles.columnsIconOnly}
                  aria-hidden="true"
                />
                <span className={styles.columnsLabel}>
                  Columns
                  <ChevronDown
                    size={14}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {table
                .getAllColumns()
                .filter((column) => column.getCanHide())
                .map((column) => (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onCheckedChange={(value) => column.toggleVisibility(value)}
                  >
                    {formatColumnLabel(column.id)}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  )
}
