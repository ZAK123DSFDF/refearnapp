import { createPolar, type Environment } from "@polar-sh/sdk/2026-10";

const environment =
  (process.env.POLAR_ENVIRONMENT as Environment | undefined) || "production";

export const polar = createPolar({
  accessToken: process.env.POLAR_ACCESS_TOKEN!,
  environment,
});

const API_URL =
  environment === "sandbox"
    ? "https://sandbox-api.polar.sh"
    : "https://api.polar.sh";

// Plain REST helper for the list/update calls
export async function polarRest<T = any>(
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(`Polar ${res.status}: ${JSON.stringify(json?.detail ?? json)}`);
  }
  return json as T;
}
