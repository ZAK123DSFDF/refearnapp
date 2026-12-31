"use client"

import * as React from "react"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { Button } from "@/components/arc/button/button"
import { useAtomValue } from "jotai"
import { buttonCustomizationAtom } from "@/store/AuthCustomizationAtom"
import styles from "./ui-dialog.module.css"

interface AppDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  description?: string
  children?: React.ReactNode
  footer?: React.ReactNode
  confirmText?: string
  confirmLoading?: boolean
  onConfirm?: () => void
  affiliate: boolean
  showFooter?: boolean
  hideCloseIcon?: boolean
  confirmColor?: string
  confirmDisabled?: boolean
  maxWidth?: number
}

export function AppDialog({
  open,
  onOpenChange,
  title = "Dialog",
  description,
  children,
  footer,
  confirmText = "Confirm",
  confirmLoading = false,
  onConfirm,
  affiliate = false,
  showFooter = true,
  confirmColor,
  confirmDisabled = false,
  maxWidth = 520,
}: AppDialogProps) {
  const {
    buttonDisabledTextColor,
    buttonBackgroundColor,
    buttonDisabledBackgroundColor,
    buttonTextColor,
  } = useAtomValue(buttonCustomizationAtom)

  const customBg = confirmLoading
    ? confirmColor || (affiliate && buttonDisabledBackgroundColor) || undefined
    : confirmColor || (affiliate && buttonBackgroundColor) || undefined
  const customColor = confirmLoading
    ? (affiliate && buttonDisabledTextColor) || undefined
    : (affiliate && buttonTextColor) || undefined

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={title}
        description={description}
        style={{ width: `min(calc(100% - 32px), ${maxWidth}px)` }}
      >
        {children}

        {showFooter && (
          <div className={styles.dialogFooter}>
            {footer ?? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => onOpenChange(false)}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  loading={confirmLoading}
                  disabled={confirmDisabled}
                  onClick={() => onConfirm?.()}
                  style={
                    customBg || customColor
                      ? {
                          backgroundColor: customBg,
                          borderColor: customBg,
                          color: customColor,
                        }
                      : undefined
                  }
                >
                  {confirmText}
                </Button>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
