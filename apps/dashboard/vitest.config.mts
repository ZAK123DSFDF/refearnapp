import { defineConfig } from "vitest/config"
import { config } from "dotenv"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL(".", import.meta.url))
const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// .env.test wins over anything already in your shell (so a dev DATABASE_URL can't leak in)
config({ path: r("./.env.test"), override: true })

for (const key of ["DATABASE_URL", "ENCRYPTION_KEY"]) {
  if (!process.env[key])
    throw new Error(
      `${key} is missing. Copy .env.test.example to .env.test and fill it in.`
    )
}

export default defineConfig({
  resolve: {
    alias: {
      "@": r("./src"),
      "server-only": r("./tests/stubs/server-only.ts"),
    },
  },
  test: {
    root,
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["./tests/setup/global-setup.ts"],
    setupFiles: ["./tests/setup/mocks.ts", "./tests/setup/stripeMock.ts"],
    // The app logs expected errors via console.error (e.g. rejected signatures); keep test output readable.
    onConsoleLog(log) {
      if (
        /Full error object|Skipping commission|Affiliate link not found|No organization found/.test(
          log
        )
      )
        return false
    },
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      DATABASE_URL: process.env.DATABASE_URL!,
      ENCRYPTION_KEY: process.env.ENCRYPTION_KEY!,
      NEXT_PUBLIC_BASE_URL:
        process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000",
      STRIPE_SECRET_KEY: "sk_test_vitest_dummy",
      STRIPE_WEBHOOK_SECRET: "whsec_vitest_secret",
    },
  },
})
