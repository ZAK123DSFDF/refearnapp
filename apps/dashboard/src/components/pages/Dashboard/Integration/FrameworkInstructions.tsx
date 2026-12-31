"use client"

import React, { useEffect, useMemo, useState } from "react"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/arc/tabs/tabs"
import { CopyButton } from "@/components/arc/copy-button/copy-button"
import { Select } from "@/components/arc/select/select"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

export default function FrameworkInstructions() {
  const [value, setValue] = useState("Next.js")
  const [origin, setOrigin] = useState("https://refearnapp.com")

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin)
    }
  }, [])

  const frameworks = useMemo(() => {
    const url = `${origin}/affiliateTrackingJavascript.js`

    return [
      {
        name: "Next.js",
        description:
          "Place the script using the built-in next/script component inside your root layout:",
        code: `<Script src="${url}" />`,
        language: "tsx",
      },
      {
        name: "TanStack Start",
        description:
          "Add the script configuration directly to the scripts array in your root route selector (src/routes/__root.tsx):",
        code: `export const Route = createRootRoute({
  head: () => ({
    scripts: [
      {
        src: '${url}',
        async: true,
      },
    ],
  }),
})`,
        language: "tsx",
      },
      {
        name: "React",
        description:
          "Insert this inside your main HTML template index.html header:",
        code: `<script src="${url}"></script>`,
        language: "html",
      },
      {
        name: "Vue",
        description: "Add the script to your public/index.html file template:",
        code: `<script src="${url}"></script>`,
        language: "html",
      },
      {
        name: "Svelte / SvelteKit",
        description: "Place this in your app.html root template:",
        code: `<script src="${url}"></script>`,
        language: "html",
      },
    ]
  }, [origin])

  return (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      <p style={{ margin: 0, color: "var(--text-secondary)" }}>
        Copy and paste the following code snippet into the appropriate location
        in your project depending on your framework:
      </p>

      <Tabs value={value} onValueChange={setValue} className="w-full">
        <div className="lg:hidden" style={{ marginBottom: "var(--space-4)" }}>
          <Select
            label="Framework"
            placeholder="Select framework"
            value={value}
            onValueChange={setValue}
            options={frameworks.map((fw) => ({
              value: fw.name,
              label: fw.name,
            }))}
          />
        </div>

        <div className="hidden lg:block">
          <TabsList>
            {frameworks.map((fw) => (
              <TabsTrigger key={fw.name} value={fw.name}>
                {fw.name}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {frameworks.map((fw) => (
          <TabsContent
            key={fw.name}
            value={fw.name}
            style={{ paddingTop: "var(--space-4)" }}
          >
            <p
              style={{
                margin: "0 0 var(--space-3)",
                fontSize: "var(--text-sm)",
                color: "var(--text-secondary)",
              }}
            >
              {fw.description}
            </p>

            <div className={styles.codeShell}>
              <div className={styles.codeHead}>
                <span className={styles.formSectionTitle}>
                  {fw.language}
                </span>
                <CopyButton value={fw.code} label="Copy" />
              </div>
              <pre className={styles.codePre}>{fw.code}</pre>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
