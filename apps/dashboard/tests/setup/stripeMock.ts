import { vi, beforeEach } from "vitest"

// vi.hoisted can't be exported directly, so keep it local and export below
const hoisted = vi.hoisted(() => ({
  retrieveSubscription: vi.fn(),
}))

vi.mock("stripe", async (importOriginal) => {
  const mod: any = await importOriginal()
  const RealStripe = mod.default
  function FakeStripe(this: unknown, ...args: any[]) {
    const real = new RealStripe(...args)
    return {
      webhooks: real.webhooks, // real signature verification
      subscriptions: {
        retrieve: (...a: any[]) => hoisted.retrieveSubscription(...a),
      },
    }
  }
  return { ...mod, default: FakeStripe }
})

beforeEach(() => {
  hoisted.retrieveSubscription.mockReset()
  hoisted.retrieveSubscription.mockResolvedValue({
    trial_start: null,
    trial_end: null,
  })
})

export const stripeMocks = hoisted
