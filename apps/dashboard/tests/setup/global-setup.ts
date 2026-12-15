import { execSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { sql } from "drizzle-orm"
import { assertTestDatabase } from "./guard"
import { TEST_RATES } from "../helpers/exchangeRates"

const appRoot = fileURLToPath(new URL("../..", import.meta.url))

export default async function setup() {
  const url = assertTestDatabase()

  // 1. Apply the normal cloud migrations (./migrations) to the TEST database.
  //    SKIP_MIGRATE=1 skips this when you know the schema is up to date.
  if (!process.env.SKIP_MIGRATE) {
    execSync("pnpm exec drizzle-kit migrate", {
      cwd: appRoot,
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: url, NEXT_PUBLIC_SELF_HOSTED: "false" },
    })
  }

  const { db } = await import("@/db/drizzle")
  const { exchangeRate } = await import("@/db/schema")

  // 2. Start every run from empty tables (drizzle's own migration table lives in the
  //    "drizzle" schema, so it is not touched).
  const res: any = await db.execute(sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)
  const names = (res.rows ?? res).map((r: any) => `"${r.tablename}"`)
  if (names.length) {
    await db.execute(sql.raw(`TRUNCATE TABLE ${names.join(", ")} RESTART IDENTITY CASCADE`))
  }

  // 3. convertToUSD() reads rates from the database, so seed fixed ones.
  await db.insert(exchangeRate).values(
    Object.entries(TEST_RATES).map(([targetCurrency, rate]) => ({
      baseCurrency: "USD",
      targetCurrency,
      rate,
      fetchedAt: new Date(),
    }))
  )

  await (db as any).$client?.end?.()
}
