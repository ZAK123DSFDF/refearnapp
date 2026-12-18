import { NextRequest } from "next/server"
import { POST } from "@/app/api/webhooks/paddle/[orgId]/route"
import { signPaddle } from "./sign"

type Opts = {
  /** sign with this secret */
  secret?: string
  /** use these headers instead of signing */
  headers?: Record<string, string>
  /** send this body instead of JSON.stringify(event) (e.g. to test tampering) */
  rawBody?: string
  /** unix seconds used in the signature (e.g. to test stale timestamps) */
  timestamp?: number
}

/** Calls the real Paddle webhook route handler in-process, like Paddle's HTTP delivery would. */
export async function sendPaddleEvent(
  orgId: string,
  event: unknown,
  opts: Opts = {}
) {
  const body = opts.rawBody ?? JSON.stringify(event)
  const headers =
    opts.headers ??
    (opts.secret
      ? signPaddle(body, opts.secret, { timestamp: opts.timestamp })
      : {})
  const req = new NextRequest(`http://localhost/api/webhooks/paddle/${orgId}`, {
    method: "POST",
    body,
    headers,
  })
  const res = await (POST as any)(req, { params: Promise.resolve({ orgId }) })
  const json = await res.json().catch(() => null)
  return { status: res.status as number, json }
}
