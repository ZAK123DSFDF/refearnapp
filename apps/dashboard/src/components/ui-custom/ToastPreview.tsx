"use client"

import { useAtomValue } from "jotai"
import { AlertCircle, CheckCircle2 } from "lucide-react"
import { toastCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import styles from "./ColorControls.module.css"

type Props = {
  type: "success" | "error"
  title: string
  description: string
}

export const ToastPreview = ({ type, title, description }: Props) => {
  const custom = useAtomValue(toastCustomizationAtom)
  const isError = type === "error"
  const background = isError
    ? custom.toastErrorBackgroundColor
    : custom.toastBackgroundColor
  const titleColor = isError
    ? custom.toastErrorTitleColor
    : custom.toastTitleColor
  const textColor = isError
    ? custom.toastErrorDescriptionColor
    : custom.toastDescriptionColor
  const Icon = isError ? AlertCircle : CheckCircle2

  return (
    <div
      className={styles.toast}
      style={{ backgroundColor: background || undefined }}
    >
      <Icon
        size={16}
        className={styles.toastIcon}
        style={{
          color: titleColor || (isError ? "var(--danger)" : "var(--success)"),
        }}
        aria-hidden="true"
      />
      <div>
        <p className={styles.toastTitle} style={{ color: titleColor || undefined }}>
          {title}
        </p>
        <p className={styles.toastText} style={{ color: textColor || undefined }}>
          {description}
        </p>
      </div>
    </div>
  )
}
