"use client"

import React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useAtomValue } from "jotai"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { Form } from "@/components/ui/form"
import { Button } from "@/components/arc/button/button"
import { InputField } from "@/components/Auth/FormFields"
import { buttonCustomizationAtom } from "@/store/AuthCustomizationAtom"
import styles from "./ui-dialog.module.css"

const emailSchema = z.object({
  newEmail: z.string().email("Enter an email like name@company.com"),
})

type EmailFormValues = z.infer<typeof emailSchema>

export default function ProfileEmailDialog({
  open,
  onClose,
  onSubmit,
  affiliate,
  loading,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (values: EmailFormValues) => void
  affiliate: boolean
  loading: boolean
}) {
  const form = useForm<EmailFormValues>({
    resolver: zodResolver(emailSchema),
    defaultValues: { newEmail: "" },
  })
  const {
    buttonDisabledTextColor,
    buttonBackgroundColor,
    buttonDisabledBackgroundColor,
    buttonTextColor,
  } = useAtomValue(buttonCustomizationAtom)

  const customBg = loading
    ? (affiliate && buttonDisabledBackgroundColor) || undefined
    : (affiliate && buttonBackgroundColor) || undefined
  const customColor = loading
    ? (affiliate && buttonDisabledTextColor) || undefined
    : (affiliate && buttonTextColor) || undefined

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent
        title="Change email"
        style={{ width: "min(calc(100% - 32px), 460px)" }}
      >
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className={styles.dialogForm}
          >
            <InputField
              control={form.control}
              name="newEmail"
              label="New email address"
              placeholder="name@company.com"
              type="email"
              autoComplete="email"
              profile
              affiliate={affiliate}
            />

            <div className={styles.dialogFormFooter}>
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                loading={loading}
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
                {loading ? "Sending" : "Send verification link"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
