"use client"

import React from "react"
import { Card } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CopyButton } from "@/components/ui/copy-button"
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter"
import { vscDarkPlus } from "react-syntax-highlighter/dist/cjs/styles/prism"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"
import { InfoCard } from "@/components/ui-custom/InfoCard"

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
    <Card className="p-6 space-y-4">
      <h4 className="text-lg font-semibold">
        Embed Affiliate Code in Checkout
      </h4>
      <p className="text-muted-foreground">
        Pass the affiliate code in the checkout session <code>metadata</code>{" "}
        when you create it on your server. Polar copies it to the resulting
        order and subscription, which is how we credit the affiliate.
      </p>

      <div className="text-sm text-muted-foreground space-y-1">
        <p>
          Requires <code>npm install @polar-sh/sdk</code> (Node.js 22 or newer).
        </p>
        <p>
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
        {/* 📱 MOBILE SELECT */}
        <div className="xl:hidden mb-4">
          <Select
            value={value}
            onValueChange={(v) => setValue(v as keyof typeof snippets)}
          >
            <SelectTrigger affiliate={false} className="w-full">
              <SelectValue placeholder="Select framework" />
            </SelectTrigger>
            <SelectContent affiliate={false}>
              {keys.map((key) => (
                <SelectItem affiliate={false} key={key} value={key}>
                  {labels[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* 💻 DESKTOP TABS */}
        <TabsList className="hidden xl:flex w-full gap-3 p-2">
          {keys.map((key) => (
            <TabsTrigger key={key} value={key} className="flex-1 text-center">
              {labels[key]}
            </TabsTrigger>
          ))}
        </TabsList>

        {keys.map((key) => (
          <TabsContent key={key} value={key}>
            <Card className="relative overflow-hidden">
              <CopyButton
                value={snippets[key]}
                className="absolute top-2 right-2 z-10 text-white"
              />
              <SyntaxHighlighter
                language="ts"
                style={vscDarkPlus}
                customStyle={{
                  margin: 0,
                  padding: "1rem",
                  fontSize: "0.875rem",
                  backgroundColor: "#1e1e1e",
                  borderRadius: "0.75rem",
                  whiteSpace: "pre",
                }}
              >
                {snippets[key]}
              </SyntaxHighlighter>
            </Card>
          </TabsContent>
        ))}
      </Tabs>

      <InfoCard
        title="Developer Strategy: AI Credit Protection"
        variant="warning"
      >
        To avoid paying commissions on low-margin items like{" "}
        <span className="text-blue-600 font-semibold">one-time AI credits</span>
        , simply omit the{" "}
        <code className="bg-slate-200 px-1.5 py-0.5 rounded text-slate-800">
          refearnapp_affiliate_code
        </code>{" "}
        from the{" "}
        <code className="bg-slate-200 px-1.5 py-0.5 rounded text-slate-800">
          metadata
        </code>{" "}
        field for those specific checkout sessions.
      </InfoCard>
    </Card>
  )
}
