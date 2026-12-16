import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"

const dir = fileURLToPath(new URL("../../fixtures/polar/", import.meta.url))

/** Names of every fixture in tests/fixtures/polar (file name without .json). */
export const listFixtureNames = () =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -".json".length))
    .sort()

/** The whole webhook body: { type, timestamp, api_version, data }. A fresh copy on every call. */
export const fixtureEvent = (name: string): any =>
  JSON.parse(readFileSync(`${dir}${name}.json`, "utf8"))

/** Just `data` (the Order / Subscription / Discount). A fresh copy on every call. */
export const fixtureData = (name: string): any => fixtureEvent(name).data

/** An ISO timestamp with 6 fractional digits, exactly like Polar sends: 2026-01-01T00:00:00.000000Z */
export const microNow = (d: Date = new Date()) =>
  d.toISOString().replace("Z", "000Z")
