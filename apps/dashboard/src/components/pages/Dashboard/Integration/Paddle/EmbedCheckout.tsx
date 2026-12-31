import React from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs"
import {
  clientLabels,
  clientSnippets,
  serverLabels,
  serverSnippets,
} from "@/util/integration/paddle/Integration"
import { CopyButton } from "@/components/arc/copy-button/copy-button"
import { Select } from "@/components/arc/select/select"
import { InfoCard } from "@/components/ui-custom/InfoCard"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

const EmbedCheckout = () => {
  return (
    <section className={orgStyles.card}>
      <h3 className={orgStyles.cardTitle}>
        Embed affiliate code in checkout
      </h3>
      <p style={{ margin: 0, color: "var(--text-secondary)" }}>
        To pass the affiliate code to Paddle Checkout, use the following code
        snippet in your server-side checkout logic:
      </p>
      <Tabs defaultValue="server" className="w-full">
        <TabsList>
          <TabsTrigger value="server">Server integration</TabsTrigger>
          <TabsTrigger value="client">Client integration</TabsTrigger>
        </TabsList>

        <TabsContent value="server" style={{ paddingTop: "var(--space-4)" }}>
          <ServerIntegration />
        </TabsContent>

        <TabsContent value="client" style={{ paddingTop: "var(--space-4)" }}>
          <ClientIntegration />
        </TabsContent>
      </Tabs>
      <InfoCard
        title="Developer strategy: AI credit protection"
        variant="warning"
      >
        To avoid paying commissions on low-margin items like{" "}
        <strong>one-time AI credits</strong>, simply omit the{" "}
        <code>refearnapp_affiliate_code</code> from the <code>customData</code>{" "}
        field for those specific checkout sessions.
      </InfoCard>
    </section>
  )
}
export default EmbedCheckout

function ServerIntegration() {
  const keys = Object.keys(serverSnippets)
  const [value, setValue] = React.useState(keys[0])

  return (
    <Tabs value={value} onValueChange={setValue} className="w-full">
      <div className="xl:hidden" style={{ marginBottom: "var(--space-4)" }}>
        <Select
          label="Server framework"
          placeholder="Select server framework"
          value={value}
          onValueChange={setValue}
          options={keys.map((key) => ({
            value: key,
            label: serverLabels[key as keyof typeof serverLabels] ?? key,
          }))}
        />
      </div>

      <div className="hidden xl:block">
        <TabsList>
          {keys.map((key) => (
            <TabsTrigger key={key} value={key}>
              {serverLabels[key as keyof typeof serverLabels] ?? key}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      {Object.entries(serverSnippets).map(([key, code]) => (
        <TabsContent
          key={key}
          value={key}
          style={{ paddingTop: "var(--space-4)" }}
        >
          <div className={styles.codeShell}>
            <div className={styles.codeHead}>
              <span className={styles.formSectionTitle}>
                {serverLabels[key as keyof typeof serverLabels] ?? key}
              </span>
              <CopyButton value={code} label="Copy" />
            </div>
            <pre className={styles.codePre}>{code}</pre>
          </div>
        </TabsContent>
      ))}
    </Tabs>
  )
}

function ClientIntegration() {
  const keys = Object.keys(clientSnippets)
  const [value, setValue] = React.useState(keys[0])

  return (
    <Tabs value={value} onValueChange={setValue} className="w-full">
      <div className="lg:hidden" style={{ marginBottom: "var(--space-4)" }}>
        <Select
          label="Client framework"
          placeholder="Select client framework"
          value={value}
          onValueChange={setValue}
          options={keys.map((key) => ({
            value: key,
            label: clientLabels[key as keyof typeof clientLabels] ?? key,
          }))}
        />
      </div>

      <div className="hidden lg:block">
        <TabsList>
          {keys.map((key) => (
            <TabsTrigger key={key} value={key}>
              {clientLabels[key as keyof typeof clientLabels] ?? key}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      {Object.entries(clientSnippets).map(([key, code]) => (
        <TabsContent
          key={key}
          value={key}
          style={{ paddingTop: "var(--space-4)" }}
        >
          <div className={styles.codeShell}>
            <div className={styles.codeHead}>
              <span className={styles.formSectionTitle}>
                {clientLabels[key as keyof typeof clientLabels] ?? key}
              </span>
              <CopyButton value={code} label="Copy" />
            </div>
            <pre className={styles.codePre}>{code}</pre>
          </div>
        </TabsContent>
      ))}
    </Tabs>
  )
}
