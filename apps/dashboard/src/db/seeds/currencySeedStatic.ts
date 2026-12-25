import { readFileSync } from "node:fs"
import { sql } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { exchangeRate } from "@/db/schema"

interface RawExchangeRate {
  base_currency: string
  target_currency: string
  rate: string
  fetched_at: string
}

function parseUtcDate(value: string): Date {
  const hasTz = /[zZ]$|[+-]\d{2}:\d{2}$/.test(value)
  return new Date(hasTz ? value : `${value}Z`)
}

async function seedStaticExchangeRates() {
  const fileUrl = new URL("./exchangeRates.json", import.meta.url)
  const raw = JSON.parse(readFileSync(fileUrl, "utf8")) as RawExchangeRate[]

  const rows = raw.map((item) => ({
    baseCurrency: item.base_currency,
    targetCurrency: item.target_currency,
    rate: item.rate,
    fetchedAt: parseUtcDate(item.fetched_at),
  }))

  if (rows.length === 0) {
    throw new Error("exchangeRates.json is empty")
  }

  await db
    .insert(exchangeRate)
    .values(rows)
    .onConflictDoUpdate({
      target: [exchangeRate.baseCurrency, exchangeRate.targetCurrency],
      set: {
        rate: sql`excluded.rate`,
        fetchedAt: sql`excluded.fetched_at`,
      },
    })

  return rows.length
}

try {
  const count = await seedStaticExchangeRates()
  console.log(
    `✅ Static exchange rates seeded (${count} currencies, 0 API calls)`
  )
  process.exit(0)
} catch (err) {
  console.error("❌ Error seeding static exchange rates:", err)
  process.exit(1)
}
