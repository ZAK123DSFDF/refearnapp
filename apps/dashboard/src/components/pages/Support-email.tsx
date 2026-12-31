"use client"

import React, { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs"
import { Button } from "@/components/arc/button/button"
import { Form } from "@/components/ui/form"
import { InputField, TextareaField } from "@/components/Auth/FormFields"
import { sendTeamSupportMessage } from "@/app/(organization)/organization/[orgId]/teams/dashboard/supportEmail/action"
import { sendSupportMessage } from "@/app/(organization)/organization/[orgId]/dashboard/supportEmail/action"
import { useAppMutation } from "@/hooks/useAppMutation"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

const supportSchema = z.object({
  header: z.string().min(1, "Enter a subject"),
  description: z.string().min(1, "Enter a message"),
})

type FormValues = z.infer<typeof supportSchema>

type SupportEmailProps = {
  affiliate: boolean
  isTeam?: boolean
  orgId: string
}

export default function SupportEmail({
  affiliate,
  isTeam = false,
  orgId,
}: SupportEmailProps) {
  const [tab, setTab] = useState<"feedback" | "support">("feedback")

  const feedbackForm = useForm<FormValues>({
    resolver: zodResolver(supportSchema),
    defaultValues: { header: "", description: "" },
  })

  const supportForm = useForm<FormValues>({
    resolver: zodResolver(supportSchema),
    defaultValues: { header: "", description: "" },
  })

  const sendMessage = isTeam ? sendTeamSupportMessage : sendSupportMessage

  const sendMutation = useAppMutation(sendMessage, {
    affiliate,
    onSuccess: () => {
      if (tab === "feedback") feedbackForm.reset()
      if (tab === "support") supportForm.reset()
    },
  })

  const onSubmit = (values: FormValues) => {
    sendMutation.mutate({
      type: tab.toUpperCase() as "FEEDBACK" | "SUPPORT",
      subject:
        values.header ||
        (tab === "feedback" ? "Feedback request" : "Support request"),
      message: values.description,
      orgId,
    })
  }

  return (
    <div className={styles.supportPage}>
      <header className={orgStyles.headerRow}>
        <div className={orgStyles.headerCopy}>
          <h1 className={orgStyles.pageTitle}>Support</h1>
          <p className={orgStyles.pageSubtitle}>
            Send feedback or request help from our team.
          </p>
        </div>
      </header>

      <section className={orgStyles.card}>
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as "feedback" | "support")}
        >
          <TabsList>
            <TabsTrigger value="feedback">Feedback</TabsTrigger>
            <TabsTrigger value="support">Support</TabsTrigger>
          </TabsList>

          <TabsContent value="feedback">
            <Form {...feedbackForm}>
              <form
                onSubmit={feedbackForm.handleSubmit(onSubmit)}
                className={styles.supportForm}
              >
                <InputField
                  control={feedbackForm.control}
                  name="header"
                  type="text"
                  label="Subject"
                  placeholder="What is this feedback about?"
                  affiliate={affiliate}
                />
                <TextareaField
                  control={feedbackForm.control}
                  name="description"
                  label="Message"
                  placeholder="Share what is working well or what we should improve"
                  affiliate={affiliate}
                  rows={6}
                />
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <Button
                    type="submit"
                    loading={sendMutation.isPending && tab === "feedback"}
                  >
                    Send feedback
                  </Button>
                </div>
              </form>
            </Form>
          </TabsContent>

          <TabsContent value="support">
            <Form {...supportForm}>
              <form
                onSubmit={supportForm.handleSubmit(onSubmit)}
                className={styles.supportForm}
              >
                <InputField
                  control={supportForm.control}
                  name="header"
                  type="text"
                  label="Issue subject"
                  placeholder="Briefly describe the issue"
                  affiliate={affiliate}
                />
                <TextareaField
                  control={supportForm.control}
                  name="description"
                  label="Details"
                  placeholder="Include steps to reproduce or any error message"
                  affiliate={affiliate}
                  rows={6}
                />
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <Button
                    type="submit"
                    loading={sendMutation.isPending && tab === "support"}
                  >
                    Submit support request
                  </Button>
                </div>
              </form>
            </Form>
          </TabsContent>
        </Tabs>
      </section>

      <p className={styles.supportNote}>
        Typical response time is under 24 hours.
      </p>
    </div>
  )
}
