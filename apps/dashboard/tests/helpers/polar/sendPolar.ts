import { NextRequest } from "next/server"
import { POST } from "@/app/api/webhooks/polar/[orgId]/route"
import { signPolar } from "./sign"

type Opts = {
  /** sign with this secret (default: sign nothing → pass `headers`) */
  secret?: string
  /** use these headers instead of signing */
  headers?: Record<string, string>
  /** send this body instead of JSON.stringify(event) (e.g. to test tampering) */
  rawBody?: string
}

/** Calls the real Polar webhook route handler in-process, like Polar's HTTP delivery would. */
export async function sendPolarEvent(
  orgId: string,
  event: unknown,
  opts: Opts = {}
) {
  const body = opts.rawBody ?? JSON.stringify(event)
  const headers =
    opts.headers ?? (opts.secret ? signPolar(body, opts.secret) : {})
  const req = new NextRequest(`http://localhost/api/webhooks/polar/${orgId}`, {
    method: "POST",
    body,
    headers,
  })
  const res = await (POST as any)(req, { params: Promise.resolve({ orgId }) })
  const json = await res.json().catch(() => null)
  return { status: res.status as number, json }
}
