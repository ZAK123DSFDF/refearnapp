"use client"

import React, { useEffect } from "react"
import { Button } from "@/components/arc/button/button"
import { Alert } from "@/components/arc/alert/alert"
import { AuthShell } from "@/components/Auth/AuthShell"
import styles from "@/components/Auth/auth.module.css"

export default function ErrorFallback({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("Error caught by boundary:", error)
  }, [error])

  return (
    <AuthShell
      affiliate={false}
      showHeader
      noHeaderRedirect
      footer={
        <p className={styles.errorMeta}>RefearnApp</p>
      }
    >
      <header className={styles.cardHeader}>
        <h1 className={styles.title}>Something went wrong</h1>
        <p className={styles.subtitle}>
          We hit an unexpected error. Try reloading the page or retry this
          action.
        </p>
      </header>

      <Alert tone="danger" title="Unexpected error">
        {error.message || "Please try again in a moment."}
      </Alert>

      <div className={styles.actionsRow}>
        <Button variant="secondary" onClick={() => location.reload()}>
          Reload page
        </Button>
        <Button onClick={() => reset()}>Try again</Button>
      </div>
    </AuthShell>
  )
}
