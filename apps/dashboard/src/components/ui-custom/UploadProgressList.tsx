"use client"

import { AlertCircle, CheckCircle2, Loader2, RotateCcw } from "lucide-react"
import { Button } from "@/components/arc/button/button"
import styles from "./FileUpload.module.css"

export interface UploadFile {
  id: string
  name: string
  status: "pending" | "processing" | "success" | "error"
  progress: number
}

interface UploadProgressListProps {
  files: UploadFile[]
  errorMessage?: string | null
  uploadId: string
  onRetry?: (uploadId: string, fileId: string) => void
}

export function UploadProgressList({
  files,
  errorMessage,
  uploadId,
  onRetry,
}: UploadProgressListProps) {
  return (
    <div className={styles.list}>
      {errorMessage && <p className={styles.error}>{errorMessage}</p>}

      {files.map((file) => (
        <div key={file.id} className={styles.file} data-status={file.status}>
          <div className={styles.fileHead}>
            {file.status === "success" ? (
              <CheckCircle2 size={16} className={styles.icon} />
            ) : file.status === "error" ? (
              <AlertCircle size={16} className={styles.icon} />
            ) : (
              <Loader2 size={16} className={`${styles.icon} ${styles.spin}`} />
            )}
            <p className={styles.fileName} title={file.name}>
              {file.name}
            </p>
            {file.status === "error" && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onRetry?.(uploadId, file.id)}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Retry
              </Button>
            )}
          </div>

          <div className={styles.track}>
            <div
              className={styles.fill}
              style={{ width: `${file.progress}%` }}
            />
          </div>

          <p className={styles.status}>
            {file.status === "pending" && `Uploading… ${file.progress}%`}
            {file.status === "processing" && "Processing…"}
            {file.status === "success" && "Completed"}
            {file.status === "error" && "Failed"}
          </p>
        </div>
      ))}
    </div>
  )
}
