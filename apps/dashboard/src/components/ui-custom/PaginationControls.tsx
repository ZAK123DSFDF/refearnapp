"use client"

import { Pagination } from "@/components/arc/pagination/pagination"
import styles from "./ui-chunk1.module.css"

interface PaginationControlsProps {
  offset: number | undefined
  tableDataLength: number
  hasNext: boolean
  setFilters: (filters: { offset: number }) => void
}

export default function PaginationControls({
  offset,
  tableDataLength,
  hasNext,
  setFilters,
}: PaginationControlsProps) {
  const PAGE_SIZE = 10
  const currentPage = Math.max(1, offset ?? 1)
  const pageCount = hasNext ? currentPage + 1 : currentPage
  const isLastPage = !hasNext || tableDataLength < PAGE_SIZE

  return (
    <div className={styles.paginationRow}>
      <p className={styles.paginationMeta}>
        Page {currentPage}
        {isLastPage ? " (last page)" : ""}
      </p>

      <Pagination
        page={currentPage}
        pageCount={pageCount}
        onPageChange={(next) => setFilters({ offset: Math.max(1, next) })}
      />
    </div>
  )
}
