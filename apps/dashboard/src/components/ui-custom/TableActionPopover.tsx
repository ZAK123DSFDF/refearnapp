"use client"

import React from "react"
import { MoreHorizontal } from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/arc/popover/popover"
import { Button } from "@/components/arc/button/button"
import styles from "./ui-chunk1.module.css"

export function TableActionPopover({
  children,
  label = "Row actions",
}: {
  children: React.ReactNode
  label?: string
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" iconOnly aria-label={label}>
          <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className={styles.popoverContent}>
        <div className={styles.popoverMenu}>{children}</div>
      </PopoverContent>
    </Popover>
  )
}
