import { execSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import postgres from "postgres"
import { sql } from "drizzle-orm"
import { assertTestDatabase } from "./guard"
import { TEST_RATES } from "../helpers/exchangeRates"

const appRoot = fileURLToPath(new URL("../..", import.meta.url))

/**
 * Drops everything and recreates an empty `public` schema, so the migrations always run
 * against a blank database. Only ever runs on a database whose name contains "test" (see guard.ts).
 */
async function resetDatabase(url: string) {
  const admin = postgres(url, { max: 1, onnotice: () => {} })
  try {
    await admin.unsafe(`
      DROP SCHEMA IF EXISTS drizzle CASCADE;
      DROP SCHEMA IF EXISTS public CASCADE;
      CREATE SCHEMA public;
      GRANT ALL ON SCHEMA public TO PUBLIC;
    `)
  } finally {
    await admin.end()
  }
}

export default async function setup() {
  const url = assertTestDatabase()

  // SKIP_MIGRATE=1 keeps the existing schema for quick reruns (the tables are still emptied below).
  if (!process.env.SKIP_MIGRATE) {
    // 1. Start from a blank database, so old rows can never break a new migration
    //    (like a unique index over duplicates left by an earlier run).
    await resetDatabase(url)

    // 2. Apply the committed cloud migrations (./migrations) to it.
    execSync("pnpm exec drizzle-kit migrate", {
      cwd: appRoot,
      stdio: "inherit",
      env: {
        ...process.env,
        DATABASE_URL: url,
        NEXT_PUBLIC_SELF_HOSTED: "false",
      },
    })
  }

  const { db } = await import("@/db/drizzle")
  const { exchangeRate } = await import("@/db/schema")

  // 3. Quick-rerun mode only: empty the tables. After a full reset they are already empty.
  if (process.env.SKIP_MIGRATE) {
    const res: any = await db.execute(
      sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
    )
    const names = (res.rows ?? res).map((r: any) => `"${r.tablename}"`)
    if (names.length) {
      await db.execute(
        sql.raw(`TRUNCATE TABLE ${names.join(", ")} RESTART IDENTITY CASCADE`)
      )
    }
  }

  // 4. convertToUSD() reads rates from the database, so seed fixed ones.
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
