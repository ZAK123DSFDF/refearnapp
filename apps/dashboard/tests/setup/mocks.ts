import { vi, beforeEach } from "vitest"
import { assertTestDatabase } from "./guard"

// Runs in every test file BEFORE any app code touches the database.
assertTestDatabase()

// Upstash Redis → in-memory fake (no network, no shared state between runs)
vi.mock("@/lib/redis", async () => {
  const { fakeRedis } = await import("./fakeRedis")
  return { redis: fakeRedis }
})

// Never send real emails. Tests assert on the calls instead.
vi.mock("@/lib/sendEmail", () => ({ sendEmail: vi.fn(async () => undefined) }))

beforeEach(async () => {
  const { fakeRedis } = await import("./fakeRedis")
  const { sendEmail } = await import("@/lib/sendEmail")
  fakeRedis.__reset()
  vi.mocked(sendEmail).mockClear()
})
