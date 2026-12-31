"use client"

import React from "react"
import { MailQuestion } from "lucide-react"
import styles from "./ui-chunk3.module.css"

interface SidebarHelpProps {
  showLabel?: boolean
}

export const SidebarHelp = ({ showLabel = true }: SidebarHelpProps) => {
  return (
    <a
      href="https://refearnapp.com/docs"
      target="_blank"
      rel="noopener noreferrer"
      className={styles.sidebarMetaLink}
    >
      <MailQuestion size={15} strokeWidth={1.75} aria-hidden="true" />
      {showLabel && <span>Help and docs</span>}
    </a>
  )
}
