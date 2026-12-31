"use client"

import React from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs"
import { CopyButton } from "@/components/arc/copy-button/copy-button"
import { Select } from "@/components/arc/select/select"
import { InfoCard } from "@/components/ui-custom/InfoCard"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

const EmbedStripeCheckout = () => {
  const snippets = {
    Nextjs_serverAction: `// Next.js Server Action (App Router)
/app/actions/stripe/createCheckoutSession.ts

"use server";
import Stripe from "stripe";
import { cookies } from "next/headers";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-04-30.basil",
});

export async function createCheckoutSession() {
  const cookieStore = await cookies();
  const affiliateCookie = cookieStore.get("refearnapp_affiliate_cookie");

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ["card"],
    mode: "payment",
    line_items: [{ price: "price_xxx", quantity: 1 }],
    success_url: "https://your-site.com/success",
    cancel_url: "https://your-site.com/cancel",
    metadata: {
      refearnapp_affiliate_code: affiliateCookie
        ? decodeURIComponent(affiliateCookie.value)
        : null,
    },
  });

  return { url: session.url };
}`,
    Nextjs_apiRoutes: `// Next.js Route Handler Example (App Router)
import Stripe from "stripe";
import { cookies } from "next/headers";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-04-30.basil",
});

export async function POST() {
  const cookieStore = cookies();
  const affiliate = cookieStore.get("refearnapp_affiliate_cookie");

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{ price: "price_xxx", quantity: 1 }],
    success_url: "https://your-site.com/success",
    cancel_url: "https://your-site.com/cancel",
    metadata: {
      refearnapp_affiliate_code: affiliate
        ? decodeURIComponent(affiliate.value)
        : null,
    },
  });

  return Response.json({ url: session.url });
}`,
    tanstack_serverFn: `// TanStack Start Server Function
// src/app/serverFunctions/checkout.ts

import { createServerFn } from "@tanstack/start";
import { getWebRequest } from "@tanstack/start/server";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-04-30.basil",
});

export const createCheckoutSession = createServerFn({ method: "POST" })
  .handler(async () => {
    const request = getWebRequest();
    // Parse the cookie safely out of the web request headers
    const cookieHeader = request?.headers.get("cookie") || "";
    const cookies = Object.fromEntries(
      cookieHeader.split("; ").map((c) => c.split("="))
    );
    const affiliateCookie = cookies["refearnapp_affiliate_cookie"];

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price: "price_xxx", quantity: 1 }],
      success_url: "https://your-site.com/success",
      cancel_url: "https://your-site.com/cancel",
      metadata: {
        refearnapp_affiliate_code: affiliateCookie
          ? decodeURIComponent(affiliateCookie)
          : null,
      },
    });

    return { url: session.url };
  });`,
    tanstack_apiRoutes: `// TanStack Start API Route
// src/routes/api/checkout.ts

import { createAPIFileRoute } from "@tanstack/start/api";
import { getCookie } from "vinxi/http";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-04-30.basil",
});

export const Route = createAPIFileRoute("/api/checkout")({
  GET: async ({ request }) => {
    // Vinxi provides ultra-fast direct event context handlers
    const affiliate = getCookie(request, "refearnapp_affiliate_cookie");

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price: "price_xxx", quantity: 1 }],
      success_url: "https://your-site.com/success",
      cancel_url: "https://your-site.com/cancel",
      metadata: {
        refearnapp_affiliate_code: affiliate
          ? decodeURIComponent(affiliate)
          : null,
      },
    });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { "Content-Type": "application/json" },
    });
  },
});`,
    express: `// Express Server Example
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

app.post("/api/checkout", async (req, res) => {
  const affiliate = req.cookies["refearnapp_affiliate_cookie"];

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{ price: "price_xxx", quantity: 1 }],
    success_url: "https://your-site.com/success",
    cancel_url: "https://your-site.com/cancel",
    metadata: {
      refearnapp_affiliate_code: affiliate
        ? decodeURIComponent(affiliate)
        : null,
    },
  });

  res.json({ url: session.url });
});`,
    sveltekit: `// SvelteKit Endpoint Example (+server.ts)
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-04-30.basil",
});

export async function POST({ cookies }) {
  const affiliate = cookies.get("refearnapp_affiliate_cookie");

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{ price: "price_xxx", quantity: 1 }],
    success_url: "https://your-site.com/success",
    cancel_url: "https://your-site.com/cancel",
    metadata: {
      refearnapp_affiliate_code: affiliate
        ? decodeURIComponent(affiliate)
        : null,
    },
  });

  return new Response(JSON.stringify({ url: session.url }), {
    headers: { "Content-Type": "application/json" },
  });
}`,
    nuxt: `// Nuxt Server Route Example (server/api/checkout.post.ts)
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-04-30.basil",
});

export default defineEventHandler(async (event) => {
  const affiliate = getCookie(event, "refearnapp_affiliate_cookie");

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{ price: "price_xxx", quantity: 1 }],
    success_url: "https://your-site.com/success",
    cancel_url: "https://your-site.com/cancel",
    metadata: {
      refearnapp_affiliate_code: affiliate
        ? decodeURIComponent(affiliate)
        : null,
    },
  });

  return { url: session.url };
});`,
  }

  const labels = {
    Nextjs_serverAction: "Next.js Server Action",
    Nextjs_apiRoutes: "Next.js API Routes",
    tanstack_serverFn: "TanStack Server Fn",
    tanstack_apiRoutes: "TanStack API Route",
    express: "Express",
    sveltekit: "SvelteKit",
    nuxt: "Nuxt",
  }

  const snippetKeys = Object.keys(snippets) as Array<keyof typeof snippets>
  const [value, setValue] = React.useState(snippetKeys[0])

  return (
    <section className={orgStyles.card}>
      <h3 className={orgStyles.cardTitle}>
        Embed affiliate code in checkout
      </h3>
      <p style={{ margin: 0, color: "var(--text-secondary)" }}>
        Pass the affiliate code in metadata when redirecting users to Stripe
        Checkout.
      </p>

      <Tabs
        value={value}
        onValueChange={(val) => setValue(val as keyof typeof snippets)}
        className="w-full"
      >
        <div className="xl:hidden" style={{ marginBottom: "var(--space-4)" }}>
          <Select
            label="Framework"
            placeholder="Select framework"
            value={value}
            onValueChange={(val) => setValue(val as keyof typeof snippets)}
            options={snippetKeys.map((key) => ({
              value: key,
              label: labels[key],
            }))}
          />
        </div>

        <div className="hidden xl:block">
          <TabsList>
            {snippetKeys.map((key) => (
              <TabsTrigger key={key} value={key}>
                {labels[key]}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {snippetKeys.map((key) => (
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

export default EmbedStripeCheckout
