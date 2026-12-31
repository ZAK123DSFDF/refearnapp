"use client"

import React from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs"
import { CopyButton } from "@/components/arc/copy-button/copy-button"
import { Select } from "@/components/arc/select/select"
import { InfoCard } from "@/components/ui-custom/InfoCard"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

// Uses @polar-sh/sdk v1+ (Node.js 22+): versioned import, snake_case fields.
const snippets = {
  Nextjs_serverAction: `// Next.js Server Action (App Router)
// /app/actions/polar/createCheckout.ts

"use server";
import { createPolar } from "@polar-sh/sdk/2026-10";
import { cookies } from "next/headers";

const polar = createPolar({
  accessToken: process.env.POLAR_ACCESS_TOKEN!,
  // environment: "sandbox", // uncomment when testing
});

export async function createCheckout() {
  const cookieStore = await cookies();
  const affiliateCookie = cookieStore.get("refearnapp_affiliate_cookie");

  const checkout = await polar.checkouts.create({
    products: ["your-product-id"],
    success_url: "https://your-site.com/success?checkout_id={CHECKOUT_ID}",
    metadata: {
      ...(affiliateCookie && {
        refearnapp_affiliate_code: decodeURIComponent(affiliateCookie.value),
      }),
    },
  });

  return { url: checkout.url };
}`,
  Nextjs_apiRoutes: `// Next.js Route Handler (App Router)
// /app/api/checkout/route.ts

import { createPolar } from "@polar-sh/sdk/2026-10";
import { cookies } from "next/headers";

const polar = createPolar({
  accessToken: process.env.POLAR_ACCESS_TOKEN!,
  // environment: "sandbox", // uncomment when testing
});

export async function POST() {
  const cookieStore = await cookies();
  const affiliate = cookieStore.get("refearnapp_affiliate_cookie");

  const checkout = await polar.checkouts.create({
    products: ["your-product-id"],
    success_url: "https://your-site.com/success?checkout_id={CHECKOUT_ID}",
    metadata: {
      ...(affiliate && {
        refearnapp_affiliate_code: decodeURIComponent(affiliate.value),
      }),
    },
  });

  return Response.json({ url: checkout.url });
}`,
  tanstack_serverFn: `// TanStack Start Server Function
// src/serverFunctions/checkout.ts

import { createServerFn } from "@tanstack/start";
import { getWebRequest } from "@tanstack/start/server";
import { createPolar } from "@polar-sh/sdk/2026-10";

const polar = createPolar({
  accessToken: process.env.POLAR_ACCESS_TOKEN!,
  // environment: "sandbox", // uncomment when testing
});

export const createCheckout = createServerFn({ method: "POST" }).handler(
  async () => {
    const request = getWebRequest();
    const cookieHeader = request?.headers.get("cookie") || "";
    const cookies = Object.fromEntries(
      cookieHeader.split("; ").map((c) => c.split("="))
    );
    const affiliateCookie = cookies["refearnapp_affiliate_cookie"];

    const checkout = await polar.checkouts.create({
      products: ["your-product-id"],
      success_url: "https://your-site.com/success?checkout_id={CHECKOUT_ID}",
      metadata: {
        ...(affiliateCookie && {
          refearnapp_affiliate_code: decodeURIComponent(affiliateCookie),
        }),
      },
    });

    return { url: checkout.url };
  }
);`,
  express: `// Express Server Example (ES modules)
import { createPolar } from "@polar-sh/sdk/2026-10";

const polar = createPolar({
  accessToken: process.env.POLAR_ACCESS_TOKEN,
  // environment: "sandbox", // uncomment when testing
});

app.post("/api/checkout", async (req, res) => {
  const affiliate = req.cookies["refearnapp_affiliate_cookie"];

  const checkout = await polar.checkouts.create({
    products: ["your-product-id"],
    success_url: "https://your-site.com/success?checkout_id={CHECKOUT_ID}",
    metadata: {
      ...(affiliate && {
        refearnapp_affiliate_code: decodeURIComponent(affiliate),
      }),
    },
  });

  res.json({ url: checkout.url });
});`,
  sveltekit: `// SvelteKit Endpoint (+server.ts)
import { createPolar } from "@polar-sh/sdk/2026-10";
import { POLAR_ACCESS_TOKEN } from "$env/static/private";

const polar = createPolar({
  accessToken: POLAR_ACCESS_TOKEN,
  // environment: "sandbox", // uncomment when testing
});

export async function POST({ cookies }) {
  const affiliate = cookies.get("refearnapp_affiliate_cookie");

  const checkout = await polar.checkouts.create({
    products: ["your-product-id"],
    success_url: "https://your-site.com/success?checkout_id={CHECKOUT_ID}",
    metadata: {
      ...(affiliate && {
        refearnapp_affiliate_code: decodeURIComponent(affiliate),
      }),
    },
  });

  return new Response(JSON.stringify({ url: checkout.url }), {
    headers: { "Content-Type": "application/json" },
  });
}`,
  nuxt: `// Nuxt Server Route (server/api/checkout.post.ts)
import { createPolar } from "@polar-sh/sdk/2026-10";

const polar = createPolar({
  accessToken: process.env.POLAR_ACCESS_TOKEN!,
  // environment: "sandbox", // uncomment when testing
});

export default defineEventHandler(async (event) => {
  const affiliate = getCookie(event, "refearnapp_affiliate_cookie");

  const checkout = await polar.checkouts.create({
    products: ["your-product-id"],
    success_url: "https://your-site.com/success?checkout_id={CHECKOUT_ID}",
    metadata: {
      ...(affiliate && {
        refearnapp_affiliate_code: decodeURIComponent(affiliate),
      }),
    },
  });

  return { url: checkout.url };
});`,
}

const labels = {
  Nextjs_serverAction: "Next.js Server Action",
  Nextjs_apiRoutes: "Next.js API Routes",
  tanstack_serverFn: "TanStack Server Fn",
  express: "Express",
  sveltekit: "SvelteKit",
  nuxt: "Nuxt",
}

export default function EmbedPolarCheckout() {
  const keys = Object.keys(snippets) as Array<keyof typeof snippets>
  const [value, setValue] = React.useState<keyof typeof snippets>(keys[0])

  return (
    <section className={orgStyles.card}>
      <h3 className={orgStyles.cardTitle}>
        Embed affiliate code in checkout
      </h3>
      <p style={{ margin: 0, color: "var(--text-secondary)" }}>
        Pass the affiliate code in the checkout session <code>metadata</code>{" "}
        when you create it on your server. Polar copies it to the resulting
        order and subscription, which is how we credit the affiliate.
      </p>

      <div
        style={{
          display: "grid",
          gap: 4,
          fontSize: "var(--text-sm)",
          color: "var(--text-secondary)",
        }}
      >
        <p style={{ margin: 0 }}>
          Requires <code>npm install @polar-sh/sdk</code> (Node.js 22 or newer).
        </p>
        <p style={{ margin: 0 }}>
          <code>POLAR_ACCESS_TOKEN</code> here is <strong>your own</strong>{" "}
          server-side token with the <code>checkouts:write</code> scope. Do not
          reuse the token you gave us in the Connect tab.
        </p>
      </div>

      <Tabs
        value={value}
        onValueChange={(v) => setValue(v as keyof typeof snippets)}
        className="w-full"
      >
        <div className="xl:hidden" style={{ marginBottom: "var(--space-4)" }}>
          <Select
            label="Framework"
            placeholder="Select framework"
            value={value}
            onValueChange={(v) => setValue(v as keyof typeof snippets)}
            options={keys.map((key) => ({ value: key, label: labels[key] }))}
          />
        </div>

        <div className="hidden xl:block">
          <TabsList>
            {keys.map((key) => (
              <TabsTrigger key={key} value={key}>
                {labels[key]}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {keys.map((key) => (
          <TabsContent
            key={key}
            value={key}
            style={{ paddingTop: "var(--space-4)" }}
          >
            <div className={styles.codeShell}>
              <div className={styles.codeHead}>
                <span className={styles.formSectionTitle}>{labels[key]}</span>
                <CopyButton value={snippets[key]} label="Copy" />
              </div>
              <pre className={styles.codePre}>{snippets[key]}</pre>
            </div>
          </TabsContent>
        ))}
      </Tabs>

      <InfoCard
        title="Developer strategy: AI credit protection"
        variant="warning"
      >
        To avoid paying commissions on low-margin items like{" "}
        <strong>one-time AI credits</strong>, simply omit the{" "}
        <code>refearnapp_affiliate_code</code> from the <code>metadata</code>{" "}
        field for those specific checkout sessions.
      </InfoCard>
    </section>
  )
}
