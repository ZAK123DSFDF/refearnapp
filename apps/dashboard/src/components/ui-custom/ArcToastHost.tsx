"use client"

import React, { type CSSProperties } from "react"
import { atom, useAtomValue } from "jotai"
import { ToastStack } from "@/components/arc/toast-stack/toast-stack"
import { toastCustomizationAtom } from "@/store/DashboardCustomizationAtom"

export type CustomToastType = "success" | "error" | "info" | "warning"

export interface ActiveToastTheme {
  affiliate: boolean
  type: CustomToastType
}

export const activeToastThemeAtom = atom<ActiveToastTheme>({
  affiliate: false,
  type: "success",
})

export function ArcToastHost() {
  const active = useAtomValue(activeToastThemeAtom)
  const custom = useAtomValue(toastCustomizationAtom)

  let vars: CSSProperties | undefined

  if (active.affiliate) {
    const isError = active.type === "error"
    const background = isError
      ? custom.toastErrorBackgroundColor
      : custom.toastBackgroundColor
    const title = isError ? custom.toastErrorTitleColor : custom.toastTitleColor
    const description = isError
      ? custom.toastErrorDescriptionColor
      : custom.toastDescriptionColor

    if (background || title || description) {
      const styleVars: Record<string, string> = {}

      if (background) {
        styleVars["--surface-raised"] = background
        styleVars["--surface-muted"] = background
        styleVars["--border"] = title
          ? `color-mix(in oklab, ${title} 14%, ${background})`
          : background
      }
      if (title) {
        styleVars["--foreground"] = title
      }
      if (description) {
        styleVars["--text-secondary"] = description
      }

      vars = styleVars as CSSProperties
    }
  }

  return (
    <div style={vars}>
      <ToastStack position="bottom-right" />
    </div>
  )
}
