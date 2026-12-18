import crypto from "node:crypto"

export const paddleH1 = (body: string, secret: string, ts: number) =>
  crypto.createHmac("sha256", secret).update(`${ts}:${body}`).digest("hex")

/** Signs a body exactly like Paddle does: "ts=<unix>;h1=<hmac>". */
export function signPaddle(
  body: string,
  secret: string,
  opts: { timestamp?: number } = {}
) {
  const ts = opts.timestamp ?? Math.floor(Date.now() / 1000)
  return {
    "content-type": "application/json",
    "paddle-signature": `ts=${ts};h1=${paddleH1(body, secret, ts)}`,
  }
}
