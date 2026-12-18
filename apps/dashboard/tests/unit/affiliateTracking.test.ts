import { describe, it, expect, vi, afterEach } from "vitest"

type CookieEntry = { value: string; maxAge?: number }

const flushPromises = () => new Promise((r) => setTimeout(r, 0))

const defaultOrg = {
  cookieLifetimeValue: 30,
  cookieLifetimeUnit: "day",
  commissionType: "PERCENTAGE",
  commissionValue: 25,
  commissionDurationValue: 1,
  commissionDurationUnit: "month",
  attributionModel: "LAST_CLICK",
}

async function runScript(opts: {
  pageUrl?: string
  scriptSrc?: string
  referrer?: string
  userAgent?: string
  initialCookies?: Record<string, string>
  orgResponse?: Record<string, unknown> | null
  orgOk?: boolean
  sendBeaconResult?: boolean
}) {
  vi.resetModules()

  const jar = new Map<string, CookieEntry>(
    Object.entries(opts.initialCookies ?? {}).map(([k, v]) => [k, { value: v }])
  )

  const pageUrl = new URL(
    opts.pageUrl ?? "https://acme.test/pricing?ref=aff_123"
  )
  const sendBeacon = vi.fn(
    (_url: string, _data: string) => opts.sendBeaconResult ?? true
  )
  const fetchMock = vi.fn(async (input: string, _init?: RequestInit) => {
    if (String(input).includes("/org?")) {
      return {
        ok: opts.orgOk ?? opts.orgResponse !== null,
        json: async () => opts.orgResponse ?? defaultOrg,
      }
    }
    return { ok: true, json: async () => ({ success: true }) }
  })
  const documentMock = {
    currentScript: {
      src:
        opts.scriptSrc ??
        "https://track.refearnapp.com/affiliateTrackingJavascript.js",
    },
    referrer: opts.referrer ?? "https://x.com/post/1",
    get cookie() {
      return [...jar.entries()]
        .map(([k, v]) => `${k}=${encodeURIComponent(v.value)}`)
        .join("; ")
    },
    set cookie(raw: string) {
      const [pair, ...attrs] = raw.split("; ")
      const eqIdx = pair.indexOf("=")
      const name = pair.slice(0, eqIdx)
      const val = decodeURIComponent(pair.slice(eqIdx + 1))
      const maxAgeAttr = attrs.find((a) =>
        a.toLowerCase().startsWith("max-age=")
      )
      jar.set(name, {
        value: val,
        maxAge: maxAgeAttr ? Number(maxAgeAttr.split("=")[1]) : undefined,
      })
    },
  }

  vi.stubGlobal("window", { location: pageUrl })
  vi.stubGlobal("document", documentMock)
  vi.stubGlobal("navigator", {
    userAgent:
      opts.userAgent ??
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36",
    sendBeacon,
  })
  vi.stubGlobal("fetch", fetchMock)

  await import("../../public/affiliateTracking")
  await flushPromises()

  return { jar, sendBeacon, fetchMock }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("affiliateTracking.ts", () => {
  it.each(["ref", "aff", "via"])(
    "reads ?%s=..., fetches /org, sends beacon to /track, and writes both cookies",
    async (param) => {
      const { jar, sendBeacon, fetchMock } = await runScript({
        pageUrl: `https://acme.test/pricing?${param}=code_abc`,
      })

      expect(fetchMock).toHaveBeenCalledWith(
        "https://track.refearnapp.com/org?code=code_abc"
      )
      expect(sendBeacon).toHaveBeenCalledTimes(1)
      const [endpoint, rawPayload] = sendBeacon.mock.calls[0]
      expect(endpoint).toBe("https://track.refearnapp.com/track")
      expect(JSON.parse(rawPayload)).toMatchObject({
        ref: "code_abc",
        referrer: "https://x.com/post/1",
        url: "https://acme.test/pricing",
        host: "acme.test",
        deviceType: "desktop",
      })

      const tracked = jar.get("refearnapp_affiliate_click_tracked")
      expect(tracked).toEqual({ value: "code_abc", maxAge: 30 * 86400 })

      const cookie = jar.get("refearnapp_affiliate_cookie")!
      expect(cookie.maxAge).toBe(30 * 86400)
      expect(JSON.parse(cookie.value)).toMatchObject({
        code: "code_abc",
        commissionType: "PERCENTAGE",
        commissionValue: 25,
        attributionModel: "LAST_CLICK",
      })
    }
  )

  it("FIRST_CLICK: does not overwrite an already-tracked affiliate", async () => {
    const { jar, sendBeacon } = await runScript({
      pageUrl: "https://acme.test/?ref=second_aff",
      initialCookies: {
        refearnapp_affiliate_click_tracked: "first_aff",
        refearnapp_affiliate_cookie: JSON.stringify({ code: "first_aff" }),
      },
      orgResponse: { ...defaultOrg, attributionModel: "FIRST_CLICK" },
    })

    expect(sendBeacon).not.toHaveBeenCalled()
    expect(jar.get("refearnapp_affiliate_click_tracked")?.value).toBe(
      "first_aff"
    )
    expect(JSON.parse(jar.get("refearnapp_affiliate_cookie")!.value).code).toBe(
      "first_aff"
    )
  })

  it("LAST_CLICK: overwrites when a different referral code is clicked", async () => {
    const { jar, sendBeacon } = await runScript({
      pageUrl: "https://acme.test/?ref=second_aff",
      initialCookies: {
        refearnapp_affiliate_click_tracked: "first_aff",
      },
      orgResponse: { ...defaultOrg, attributionModel: "LAST_CLICK" },
    })

    expect(sendBeacon).toHaveBeenCalledTimes(1)
    expect(jar.get("refearnapp_affiliate_click_tracked")?.value).toBe(
      "second_aff"
    )
    expect(JSON.parse(jar.get("refearnapp_affiliate_cookie")!.value).code).toBe(
      "second_aff"
    )
  })

  it("LAST_CLICK: skips duplicate tracking when the same code is already tracked", async () => {
    const { sendBeacon } = await runScript({
      pageUrl: "https://acme.test/?ref=same_aff",
      initialCookies: { refearnapp_affiliate_click_tracked: "same_aff" },
      orgResponse: { ...defaultOrg, attributionModel: "LAST_CLICK" },
    })
    expect(sendBeacon).not.toHaveBeenCalled()
  })

  it("does nothing when URL has no referral parameter", async () => {
    const { jar, fetchMock, sendBeacon } = await runScript({
      pageUrl: "https://acme.test/pricing",
    })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(sendBeacon).not.toHaveBeenCalled()
    expect(jar.size).toBe(0)
  })

  it("ignores bots via User-Agent", async () => {
    const { jar, fetchMock, sendBeacon } = await runScript({
      pageUrl: "https://acme.test/?ref=code_abc",
      userAgent:
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(sendBeacon).not.toHaveBeenCalled()
    expect(jar.size).toBe(0)
  })

  it("falls back to fetch(..., { keepalive: true }) if sendBeacon returns false", async () => {
    const { fetchMock } = await runScript({
      pageUrl: "https://acme.test/?ref=code_abc",
      sendBeaconResult: false,
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://track.refearnapp.com/track",
      expect.objectContaining({
        method: "POST",
        mode: "no-cors",
        keepalive: true,
      })
    )
  })

  it("does not set cookies when /org returns non-OK", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const { jar, sendBeacon } = await runScript({
      pageUrl: "https://acme.test/?ref=bad_code",
      orgOk: false,
    })
    expect(sendBeacon).not.toHaveBeenCalled()
    expect(jar.size).toBe(0)
    errSpy.mockRestore()
  })
})
