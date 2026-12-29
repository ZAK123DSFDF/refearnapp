"use client"

import React from "react"
import Link from "next/link"
import { ArrowLeft, ShieldX } from "lucide-react"
import { AuthShell } from "@/components/Auth/AuthShell"
import styles from "@/components/Auth/auth.module.css"

type Props = {
  message?: string
}

const InvalidAppSumoKey = ({ message }: Props) => {
  return (
    <AuthShell affiliate={false} showHeader centered>
      <div className={styles.statusIconRow}>
        <ShieldX
          size={24}
          strokeWidth={1.75}
          className={styles.statusIconDanger}
          aria-hidden="true"
        />
      </div>

      <header className={styles.cardHeader}>
        <h1 className={styles.title}>Activation failed</h1>
        <p className={styles.subtitle}>
          {message ||
            "The license key could not be verified, has already been claimed, or has expired."}
        </p>
      </header>

      <div className={styles.footerLine}>
        <Link href="/login" className={styles.textLink}>
          <span className={styles.inlineControl}>
            <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            Back to sign in
          </span>
        </Link>
      </div>
    </AuthShell>
  )
}

export default InvalidAppSumoKey
