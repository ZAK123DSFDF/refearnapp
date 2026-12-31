"use client"

import React from "react"
import { UseFormReturn } from "react-hook-form"
import { z } from "zod"
import { useAtomValue } from "jotai"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { Form } from "@/components/ui/form"
import { Button } from "@/components/arc/button/button"
import { InputField } from "@/components/Auth/FormFields"
import { DialogCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DialogCustomizationOptions"
import { DashboardThemeCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardThemeCustomizationOptions"
import { InputCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/InputCustomizationOptions"
import { DashboardButtonCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/DashboardButtonCustomizationOptions"
import {
  currentPasswordSchema,
  newPasswordSchema,
} from "@/lib/schema/passwordSchema"
import { dashboardButtonCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import styles from "@/components/ui-custom/ui-dialog.module.css"

type CurrentPasswordFormValues = z.infer<typeof currentPasswordSchema>
type NewPasswordFormValues = z.infer<typeof newPasswordSchema>

interface ProfileDialogProps {
  showPasswordModal: boolean
  resetPasswordModal: () => void
  currentPasswordForm: UseFormReturn<CurrentPasswordFormValues>
  newPasswordForm: UseFormReturn<NewPasswordFormValues>
  onSubmitValidateCurrent: (data: any) => void
  onSubmitUpdatePassword: (data: any) => void
  validatePassword: { isPending: boolean }
  updatePassword: { isPending: boolean }
  step: "current" | "new"
  affiliate: boolean
  isPreview?: boolean
}

export default function ProfileDialog({
  showPasswordModal,
  resetPasswordModal,
  currentPasswordForm,
  newPasswordForm,
  onSubmitValidateCurrent,
  onSubmitUpdatePassword,
  validatePassword,
  updatePassword,
  step,
  affiliate,
  isPreview = false,
}: ProfileDialogProps) {
  const dashboardButton = useAtomValue(dashboardButtonCustomizationAtom)

  const isPending =
    step === "current" ? validatePassword.isPending : updatePassword.isPending
  const customBg = isPending
    ? (affiliate && dashboardButton.dashboardButtonDisabledBackgroundColor) ||
      undefined
    : (affiliate && dashboardButton.dashboardButtonBackgroundColor) || undefined
  const customColor = isPending
    ? (affiliate && dashboardButton.dashboardButtonDisabledTextColor) ||
      undefined
    : (affiliate && dashboardButton.dashboardButtonTextColor) || undefined
  const customStyle =
    customBg || customColor
      ? {
          backgroundColor: customBg,
          borderColor: customBg,
          color: customColor,
        }
      : undefined

  return (
    <Dialog
      open={showPasswordModal}
      onOpenChange={(next) => {
        if (!next) resetPasswordModal()
      }}
    >
      <DialogContent
        title={
          step === "current" ? "Verify current password" : "Set new password"
        }
        style={{ width: "min(calc(100% - 32px), 460px)" }}
      >
        {step === "current" ? (
          <Form {...currentPasswordForm}>
            <form
              onSubmit={currentPasswordForm.handleSubmit(
                onSubmitValidateCurrent
              )}
              className={styles.dialogForm}
            >
              {isPreview && (
                <div className={styles.previewInputCorner}>
                  <InputCustomizationOptions size="w-6 h-6" />
                </div>
              )}
              <InputField
                control={currentPasswordForm.control}
                name="currentPassword"
                label="Current password"
                placeholder="Enter current password"
                type="password"
                autoComplete="current-password"
                showPasswordToggle
                affiliate={affiliate}
              />
              <div className={styles.dialogFormFooter}>
                {isPreview && (
                  <div className={styles.previewBar}>
                    <DialogCustomizationOptions triggerSize="w-6 h-6" />
                    <DashboardThemeCustomizationOptions
                      name="dialogHeaderColor"
                      buttonSize="w-4 h-4"
                    />
                    <DashboardButtonCustomizationOptions triggerSize="w-6 h-6" />
                  </div>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={resetPasswordModal}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  loading={validatePassword.isPending}
                  style={customStyle}
                >
                  {validatePassword.isPending ? "Validating" : "Continue"}
                </Button>
              </div>
            </form>
          </Form>
        ) : (
          <Form {...newPasswordForm}>
            <form
              key={step}
              onSubmit={newPasswordForm.handleSubmit(onSubmitUpdatePassword)}
              className={styles.dialogForm}
            >
              {isPreview && (
                <div className={styles.previewInputCorner}>
                  <InputCustomizationOptions size="w-6 h-6" />
                </div>
              )}
              <InputField
                control={newPasswordForm.control}
                name="newPassword"
                label="New password"
                placeholder="Enter new password"
                type="password"
                autoComplete="new-password"
                showPasswordToggle
                affiliate={affiliate}
              />
              <InputField
                control={newPasswordForm.control}
                name="confirmPassword"
                label="Confirm password"
                placeholder="Re-enter password"
                type="password"
                autoComplete="new-password"
                showPasswordToggle
                affiliate={affiliate}
              />
              <div className={styles.dialogFormFooter}>
                {isPreview && (
                  <div className={styles.previewBar}>
                    <DialogCustomizationOptions triggerSize="w-6 h-6" />
                    <DashboardThemeCustomizationOptions
                      name="dialogHeaderColor"
                      buttonSize="w-4 h-4"
                    />
                    <DashboardButtonCustomizationOptions triggerSize="w-6 h-6" />
                  </div>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={resetPasswordModal}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  loading={updatePassword.isPending}
                  style={customStyle}
                >
                  {updatePassword.isPending ? "Updating" : "Update password"}
                </Button>
              </div>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  )
}
