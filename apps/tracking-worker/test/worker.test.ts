// apps/tracking-worker/test/worker.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { RedisLinkMetadata } from '../src/redisLinkMetadata';

const kv = new Map<string, string>();
const hashes = new Map<string, Map<string, number>>();
const sets = new Map<string, Set<string>>();

vi.mock('@upstash/redis/cloudflare', () => ({
	Redis: {
		fromEnv: () => ({
			get: async (k: string) => kv.get(k) ?? null,
			hincrby: async (k: string, f: string, n: number) => {
				const h = hashes.get(k) ?? new Map<string, number>();
				const next = (h.get(f) ?? 0) + n;
				h.set(f, next);
				hashes.set(k, h);
				return next;
			},
			incr: async (k: string) => {
				const next = Number(kv.get(k) ?? 0) + 1;
				kv.set(k, String(next));
				return next;
			},
			expire: async () => 1,
			sadd: async (k: string, ...vals: string[]) => {
				const s = sets.get(k) ?? new Set<string>();
				vals.forEach((v) => s.add(v));
				sets.set(k, s);
				return vals.length;
			},
		}),
	},
}));

import worker from '../src/index';

let seq = 0;
const uniqueCode = () => `link_${Date.now()}_${++seq}`;

const makeOrg = (overrides: Partial<RedisLinkMetadata> = {}): RedisLinkMetadata => ({
	orgId: 'org_test',
	ownerId: 'owner_test',
	planType: 'PRO',
	paymentType: 'SUBSCRIPTION',
	expiresAt: null,
	name: 'Acme',
	websiteUrl: 'acme.test',
	referralParam: 'ref',
	cookieLifetimeValue: '30',
	cookieLifetimeUnit: 'day',
	commissionType: 'PERCENTAGE',
	commissionValue: '50',
	commissionDurationValue: '30',
	commissionDurationUnit: 'day',
	attributionModel: 'LAST_CLICK',
	currency: 'USD',
	...overrides,
});

function makeCtx() {
	const pending: Promise<unknown>[] = [];
	return {
		waitUntil: (p: Promise<unknown>) => pending.push(p),
		flush: () => Promise.all(pending),
	};
}

const env = { ENVIRONMENT: 'test', IS_SELF_HOSTED: 'false' };

beforeEach(() => {
	kv.clear();
	hashes.clear();
	sets.clear();
});

describe('tracking-worker fetch handler', () => {
	it('GET /org returns numeric org config and blocks bots', async () => {
		const code = uniqueCode();
		kv.set(`ref:${code}`, JSON.stringify(makeOrg()));

		const botRes = await worker.fetch(
			new Request(`https://track.test/org?code=${code}`, {
				headers: { 'user-agent': 'Googlebot/2.1' },
			}),
			env,
			makeCtx(),
		);
		expect(botRes.status).toBe(403);

		const okRes = await worker.fetch(
			new Request(`https://track.test/org?code=${code}`, {
				headers: { 'user-agent': 'Mozilla/5.0' },
			}),
			env,
			makeCtx(),
		);
		expect(okRes.status).toBe(200);
		expect(await okRes.json()).toMatchObject({
			cookieLifetimeValue: 30,
			cookieLifetimeUnit: 'day',
			commissionValue: 50,
			attributionModel: 'LAST_CLICK',
		});
	});

	it('POST /track aggregates click into sync_batch and increments usage counter', async () => {
		const code = uniqueCode();
		kv.set(`ref:${code}`, JSON.stringify(makeOrg({ ownerId: 'owner_42' })));

		const ctx = makeCtx();
		const res = await worker.fetch(
			new Request('https://track.test/track', {
				method: 'POST',
				headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0' },
				body: JSON.stringify({
					ref: code,
					referrer: 'https://t.co/xyz',
					url: 'https://acme.test/pricing?ref=' + code,
					host: 'acme.test',
					browser: 'Chrome',
					os: 'Windows',
					deviceType: 'desktop',
				}),
			}),
			env,
			ctx,
		);
		await ctx.flush();

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ success: true });

		const batch = hashes.get('sync_batch')!;
		expect(batch.size).toBe(1);
		const [[aggKey, count]] = [...batch.entries()];
		expect(count).toBe(1);

		const parts = aggKey.split(':::');
		expect(parts[0]).toBe(code);
		expect(parts[1]).toBe('org_test');
		expect(parts[4]).toBe('acme.test');
		expect(parts[5]).toBe('x.com');
		expect(parts[6]).toBe('desktop');
		expect(parts[7]).toBe('Chrome');
		expect(parts[8]).toBe('Windows');
		expect(parts[9]).toBe('https://acme.test/pricing');

		const monthStr = new Date().toISOString().slice(0, 7);
		expect(kv.get(`usage:total_clicks:owner_42:${monthStr}`)).toBe('1');
	});

	it('POST /track skips expired subscriptions and bots', async () => {
		const code = uniqueCode();
		kv.set(`ref:${code}`, JSON.stringify(makeOrg({ expiresAt: new Date(Date.now() - 10_000).toISOString() })));

		const ctx = makeCtx();
		const res = await worker.fetch(
			new Request('https://track.test/track', {
				method: 'POST',
				headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0' },
				body: JSON.stringify({ ref: code }),
			}),
			env,
			ctx,
		);
		await ctx.flush();

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ success: false, reason: 'Tracking disabled' });
		expect(hashes.get('sync_batch')).toBeUndefined();
	});

	it('POST /track-signup records lead in sync:leads and returns credentialed CORS headers', async () => {
		const code = uniqueCode();
		kv.set(`ref:${code}`, JSON.stringify(makeOrg({ orgId: 'org_lead' })));

		const ctx = makeCtx();
		const res = await worker.fetch(
			new Request('https://track.test/track-signup', {
				method: 'POST',
				headers: {
					'content-type': 'application/json',
					Origin: 'https://acme.test',
				},
				body: JSON.stringify({
					email: 'NewUser@Example.COM',
					manualCookieData: JSON.stringify({ code }),
				}),
			}),
			env,
			ctx,
		);
		await ctx.flush();

		expect(res.status).toBe(200);
		expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://acme.test');
		expect(res.headers.get('Access-Control-Allow-Credentials')).toBe('true');

		const dateStr = new Date().toISOString().slice(0, 10);
		expect([...(sets.get(`sync:leads:org_lead:${dateStr}`) ?? [])]).toEqual([`newuser@example.com:::${code}`]);
	});

	it('OPTIONS /track-signup returns credentialed CORS headers', async () => {
		const res = await worker.fetch(
			new Request('https://track.test/track-signup', {
				method: 'OPTIONS',
				headers: { Origin: 'https://acme.test' },
			}),
			env,
			makeCtx(),
		);

		expect(res.status).toBe(200);
		expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://acme.test');
		expect(res.headers.get('Access-Control-Allow-Credentials')).toBe('true');
	});

	it('POST /track-signup validates payload, org existence, and increments Redis counters', async () => {
		// 400 when email or manualCookieData is missing
		const missing = await worker.fetch(
			new Request('https://track.test/track-signup', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email: 'a@b.com' }),
			}),
			env,
			makeCtx(),
		);
		expect(missing.status).toBe(400);

		// 404 when affiliate code is not in Redis
		const notFound = await worker.fetch(
			new Request('https://track.test/track-signup', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					email: 'a@b.com',
					manualCookieData: JSON.stringify({ code: uniqueCode() }),
				}),
			}),
			env,
			makeCtx(),
		);
		expect(notFound.status).toBe(404);

		// 500 when manualCookieData is invalid JSON
		const badJson = await worker.fetch(
			new Request('https://track.test/track-signup', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email: 'a@b.com', manualCookieData: '{bad' }),
			}),
			env,
			makeCtx(),
		);
		expect(badJson.status).toBe(500);

		// Valid signup increments usage:total_signups and stats:<orgId>:<date>
		const code = uniqueCode();
		kv.set(`ref:${code}`, JSON.stringify(makeOrg({ orgId: 'org_s', ownerId: 'owner_s' })));

		const ctx = makeCtx();
		const ok = await worker.fetch(
			new Request('https://track.test/track-signup', {
				method: 'POST',
				headers: { 'content-type': 'application/json', Origin: 'https://acme.test' },
				body: JSON.stringify({
					email: 'Lead@Example.COM',
					manualCookieData: JSON.stringify({ code }),
				}),
			}),
			env,
			ctx,
		);
		await ctx.flush();

		expect(ok.status).toBe(200);
		const now = new Date();
		const dateStr = now.toISOString().slice(0, 10);
		const monthStr = now.toISOString().slice(0, 7);

		expect(kv.get(`usage:total_signups:owner_s:${monthStr}`)).toBe('1');
		expect(hashes.get(`stats:org_s:${dateStr}`)?.get('signups')).toBe(1);
		expect([...(sets.get(`sync:leads:org_s:${dateStr}`) ?? [])]).toEqual([`lead@example.com:::${code}`]);
	});
});
