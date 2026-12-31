"use client"

import React from "react"
import { AlertCircle, CheckCircle2 } from "lucide-react"
import { Badge } from "@/components/arc/badge/badge"
import styles from "./ui-chunk3.module.css"

export function SimulationInfoCard({
  errorMessage,
  successMessage,
  className,
}: {
  errorMessage: React.ReactNode
  successMessage: React.ReactNode
  className?: string
}) {
  return (
    <div className={[styles.simCard, className].filter(Boolean).join(" ")}>
      <div className={styles.simHead}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Badge tone="info" size="sm">
            Preview mode
          </Badge>
          <span className={styles.formSectionTitle}>Simulation guide</span>
        </div>
      </div>

      <p className={styles.simRow}>
        <AlertCircle
          size={15}
          strokeWidth={1.75}
          style={{ color: "var(--danger)", flex: "none" }}
          aria-hidden="true"
        />
        <span>{errorMessage}</span>
      </p>

      <p className={styles.simRow}>
        <CheckCircle2
          size={15}
          strokeWidth={1.75}
          style={{ color: "var(--success)", flex: "none" }}
          aria-hidden="true"
        />
        <span>{successMessage}</span>
      </p>
    </div>
  )
}
