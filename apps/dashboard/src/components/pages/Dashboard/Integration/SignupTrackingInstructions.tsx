"use client"

import React, { useEffect, useMemo, useState } from "react"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/arc/tabs/tabs"
import { CopyButton } from "@/components/arc/copy-button/copy-button"
import { Select } from "@/components/arc/select/select"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

export default function SignupTrackingInstructions() {
  const [value, setValue] = useState("React / Next.js")
  const [origin, setOrigin] = useState("https://refearnapp.com")

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin)
    }
  }, [])

  const guides = useMemo(
    () => [
      {
        name: "React / Next.js",
        description: "Install via npm and use in your signup components.",
        language: "tsx",
        code: `// 1. Install the package
// npm install @refearnapp/js

import { initRefearnapp, trackSignup } from "@refearnapp/js";

// 2. Initialize (Only once, e.g., in layout.tsx or _app.tsx)
initRefearnapp("${origin}");

// 3. Track signup in your form handler
const onSuccess = async (email: string) => {
  const result = await trackSignup(email);
  if (result.success) console.log("Lead tracked!");
};`,
      },
      {
        name: "TanStack Start",
        description:
          "Call the tracking function inside your client side signup router handlers or component logic.",
        language: "tsx",
        code: `// 1. Install the package
// npm install @refearnapp/js

import { initRefearnapp, trackSignup } from "@refearnapp/js";

// 2. Initialize (e.g., inside your src/routes/__root.tsx component or main entry point)
if (typeof window !== "undefined") {
  initRefearnapp("${origin}");
}

// 3. Track during submission on the client side
const handleSignupSubmit = async (email: string) => {
  const result = await trackSignup(email);
  if (result.success) {
    console.log("Conversion registered!");
  }
};`,
      },
      {
        name: "Vue",
        description: "Import the tracking functions into your Vue components.",
        language: "javascript",
        code: `// npm install @refearnapp/js

import { initRefearnapp, trackSignup } from "@refearnapp/js";

// Initialize in main.js
initRefearnapp("${origin}");

// In your signup component
const handleSignup = async (email) => {
  await trackSignup(email);
};`,
      },
      {
        name: "Svelte",
        description: "Import directly into your Svelte script tags.",
        language: "javascript",
        code: `// npm install @refearnapp/js

<script>
  import { initRefearnapp, trackSignup } from "@refearnapp/js";
  
  initRefearnapp("${origin}");

  async function onSignup(email) {
    const res = await trackSignup(email);
  }
</script>`,
      },
      {
        name: "Plain JS",
        description:
          "Use the global functions if using the script tag directly.",
        language: "html",
        code: `<script src="${origin}/affiliateTrackingJavascript.js"></script>

<script>
  // 2. Initialize with your domain
  // Note: Depending on your build, these may be on window.refearnapp
  initRefearnapp("${origin}");

  async function handleSignup(email) {
    await trackSignup(email);
  }
</script>`,
      },
    ],
    [origin]
  )

  return (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      <div style={{ display: "grid", gap: "var(--space-1)" }}>
        <h3 className={orgStyles.cardTitle}>Track leads (signups)</h3>
        <p style={{ margin: 0, color: "var(--text-secondary)" }}>
          Use our official JavaScript library to link a user&apos;s email
          address to the affiliate who referred them. This allows us to
          attribute conversions to the correct partner.
        </p>
      </div>

      <Tabs value={value} onValueChange={setValue} className="w-full">
        <div className="lg:hidden" style={{ marginBottom: "var(--space-4)" }}>
          <Select
            label="Framework"
            placeholder="Select framework"
            value={value}
            onValueChange={setValue}
            options={guides.map((g) => ({ value: g.name, label: g.name }))}
          />
        </div>

        <div className="hidden lg:block">
          <TabsList>
            {guides.map((g) => (
              <TabsTrigger key={g.name} value={g.name}>
                {g.name}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {guides.map((g) => (
          <TabsContent
            key={g.name}
            value={g.name}
            style={{ paddingTop: "var(--space-4)" }}
          >
            <p
              style={{
                margin: "0 0 var(--space-3)",
                fontSize: "var(--text-sm)",
                color: "var(--text-secondary)",
              }}
            >
              {g.description}
            </p>
            <div className={styles.codeShell}>
              <div className={styles.codeHead}>
                <span className={styles.formSectionTitle}>{g.language}</span>
                <CopyButton value={g.code} label="Copy" />
              </div>
              <pre className={styles.codePre}>{g.code}</pre>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
