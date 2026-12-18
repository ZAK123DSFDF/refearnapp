import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type CookieRecord = { value: string; attrs: string[] };

function setupDom(initialCookies: Record<string, string> = {}) {
  const jar = new Map<string, CookieRecord>(
    Object.entries(initialCookies).map(([k, v]) => [
      k,
      { value: v, attrs: [] },
    ]),
  );

  const documentMock = {
    get cookie() {
      return [...jar.entries()]
        .map(([k, v]) => `${k}=${encodeURIComponent(v.value)}`)
        .join("; ");
    },
    set cookie(raw: string) {
      const [pair, ...attrs] = raw.split(";").map((s) => s.trim());
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq);
      const value = decodeURIComponent(pair.slice(eq + 1));
      jar.set(name, { value, attrs });
    },
  };

  vi.stubGlobal("document", documentMock);
  return jar;
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-18T10:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("initRefearnapp & trackSignup", () => {
  it("returns error and skips fetch when refearnapp_affiliate_cookie is missing", async () => {
    setupDom();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { trackSignup } = await import("../index");
    const res = await trackSignup("User@Example.com");

    expect(res).toEqual({ success: false, error: "No affiliate data found" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns error and does not overwrite cookie or call fetch when cookie is expired", async () => {
    const expiredPayload = JSON.stringify({
      code: "aff_123",
      expiresAt: Date.now() - 5_000,
    });
    const jar = setupDom({ refearnapp_affiliate_cookie: expiredPayload });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { trackSignup } = await import("../index");
    const res = await trackSignup("User@Example.com");

    expect(res).toEqual({ success: false, error: "Cookie already expired" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(jar.get("refearnapp_affiliate_cookie")?.value).toBe(expiredPayload);
  });

  it("updates cookie with lowercased email + remaining Max-Age and posts to /track-signup", async () => {
    const remainingSeconds = 1234;
    const initial = {
      code: "aff_123",
      commissionType: "PERCENTAGE",
      commissionValue: 30,
      attributionModel: "LAST_CLICK",
      expiresAt: Date.now() + remainingSeconds * 1000 + 500, // floors to 1234
    };
    const jar = setupDom({
      refearnapp_affiliate_cookie: JSON.stringify(initial),
    });

    const fetchMock = vi.fn(async () => ({
      json: async () => ({ success: true }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const { initRefearnapp, trackSignup } = await import("../index");
    initRefearnapp("http://127.0.0.1:8787/");
    const res = await trackSignup("Zak@Example.COM");

    expect(res).toEqual({ success: true });

    // Cookie overwritten with lowercased email + remaining Max-Age
    const updated = jar.get("refearnapp_affiliate_cookie")!;
    expect(JSON.parse(updated.value)).toEqual({
      ...initial,
      email: "zak@example.com",
    });
    expect(updated.attrs).toEqual([
      "Path=/",
      `Max-Age=${remainingSeconds}`,
      "SameSite=Lax",
    ]);

    // Worker request uses cleaned baseUrl and credentials: "include"
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:8787/track-signup",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "Zak@Example.COM",
          manualCookieData: updated.value,
        }),
        credentials: "include",
      },
    );
  });

  it("defaults Max-Age to 30 days (2592000s) when expiresAt is absent", async () => {
    const jar = setupDom({
      refearnapp_affiliate_cookie: JSON.stringify({ code: "aff_no_exp" }),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ json: async () => ({ success: true }) })),
    );

    const { trackSignup } = await import("../index");
    await trackSignup("a@b.com");

    expect(jar.get("refearnapp_affiliate_cookie")?.attrs).toContain(
      "Max-Age=2592000",
    );
  });

  it("initRefearnapp adds https:// when missing and ignores empty input", async () => {
    setupDom({
      refearnapp_affiliate_cookie: JSON.stringify({ code: "aff_123" }),
    });
    const fetchMock = vi.fn(async () => ({
      json: async () => ({ success: true }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const { initRefearnapp, trackSignup } = await import("../index");
    initRefearnapp("  track.acme.com/  ");
    initRefearnapp(""); // should be ignored
    await trackSignup("a@b.com");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://track.acme.com/track-signup",
      expect.any(Object),
    );
  });

  it("returns Network or Configuration Error if fetch rejects or cookie JSON is corrupt", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    setupDom({ refearnapp_affiliate_cookie: "{not-json" });
    vi.stubGlobal("fetch", vi.fn());

    const { trackSignup } = await import("../index");
    expect(await trackSignup("a@b.com")).toEqual({
      success: false,
      error: "Network or Configuration Error",
    });

    setupDom({
      refearnapp_affiliate_cookie: JSON.stringify({ code: "aff_123" }),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    expect(await trackSignup("a@b.com")).toEqual({
      success: false,
      error: "Network or Configuration Error",
    });
    errSpy.mockRestore();
  });
});
