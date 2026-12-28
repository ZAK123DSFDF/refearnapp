import { Redis } from '@upstash/redis/cloudflare';
import { shouldTrackRedis } from './shouldTrackRedis';
import { getOrgSettings } from './getOrgSettings';
import { beautifyReferrer } from './beautifyReferrer';
import { handleScheduled, triggerDbBackup, triggerWorkflow } from './scheduled';
const BOT_REGEX = /bot|googlebot|crawler|spider|robot|crawling|facebookexternalhit|facebookcatalog/i;
export default {
	async fetch(request: Request, env: any, ctx: any): Promise<Response> {
		const url = new URL(request.url);
		const redis = Redis.fromEnv(env);
		const PAGES_URL = env.PAGES_URL || 'https://refearnapp.pages.dev';
		const VERCEL_ORIGIN = env.MAIN_APP_URL || 'https://origin.refearnapp.com';
		const PRIMARY_HOST = env.PRIMARY_HOST || 'www.refearnapp.com';
		function isEnabled(value: string | undefined): boolean {
			return value?.toLowerCase() === 'true' || value === '1';
		}
		const isSelfHosted = isEnabled(env.IS_SELF_HOSTED);

		// Handle the Virtual Simulator Route
		const isSimulator = url.pathname.startsWith('/simulator');
		if (env.ENVIRONMENT === 'development' && isSimulator) {
			const SIMULATOR_URL = env.SIMULATOR_URL || 'http://localhost:3001';
			return await fetch(`${SIMULATOR_URL}${url.pathname}${url.search}`, request);
		}

		// Handle the Tracking Script Proxying
		const isTrackingScript =
			url.pathname.endsWith('affiliateTrackingJavascript.js') || url.pathname.endsWith('affiliateTrackingJavascript.dev.js');
		if (isTrackingScript) {
			const scriptRequest = new Request(`${VERCEL_ORIGIN}${url.pathname}`, request);
			const response = await fetch(scriptRequest);
			const newResp = new Response(response.body, response);
			newResp.headers.set('Access-Control-Allow-Origin', '*');
			return newResp;
		}
		// 1. SPECIFIC PUBLIC ASSETS (Strict Whitelist)
		// These are the files you manually put in /public
		const publicAssets = [
			'/apple-touch-icon.png',
			'/favicon.ico',
			'/favicon.svg',
			'/favicon-96x96.png',
			'/opengraph-update.png',
			'/refearnapp.svg',
			'/robots.txt',
			'/sitemap-index.xml',
			'/sitemap-0.xml',
			'/sitemap.xml',
			'/llms.txt',
		];
		const isNextAsset = url.pathname.startsWith('/_next/');
		const isStaticImage = /\.(png|jpg|jpeg|gif|webp|svg|ico)$/i.test(url.pathname);
		// 2. CHECK IF ROUTE BELONGS TO ASTRO
		const isHome = url.pathname === '/';
		const isExplicitAsset = publicAssets.includes(url.pathname);
		const isLegalPage = ['/terms', '/privacy-policy', '/refund-policy'].includes(url.pathname);
		const isContactPage = url.pathname === '/contact';
		const isToolPage = url.pathname.startsWith('/tools/');
		const isComparePage = url.pathname === '/alternative' || url.pathname.startsWith('/alternative/');
		const isOneTimePage = url.pathname === '/one-time-alternative' || url.pathname.startsWith('/one-time-alternative/');
		const isOpenSourcePage = url.pathname === '/open-source-alternative' || url.pathname.startsWith('/open-source-alternative/');
		const isSelfHostedAlternativePage = url.pathname === '/self-hosted-alternative' || url.pathname.startsWith('/self-hosted-alternative/');
		// Astro compiled files (JS/CSS) always live here.
		// Your Vercel app likely doesn't use this specific folder name.
		const isCompiledAsset = url.pathname.startsWith('/_astro/');
		const isDocsPage = url.pathname.startsWith('/docs');
		const isChangelogPage = url.pathname === '/changelog' || url.pathname.startsWith('/changelog/');
		const isBlogPage = url.pathname.startsWith('/blog');
		const shouldServeAstro =
			isBlogPage ||
			isExplicitAsset ||
			isCompiledAsset ||
			(!isSelfHosted &&
				(isHome ||
					isLegalPage ||
					isContactPage ||
					isToolPage ||
					isComparePage ||
					isOneTimePage ||
					isOpenSourcePage ||
					isSelfHostedAlternativePage ||
					isDocsPage ||
					isChangelogPage));
		if (shouldServeAstro) {
			const resp = await fetch(`${PAGES_URL}${url.pathname}${url.search}`);
			const newResp = new Response(resp.body, resp);
			newResp.headers.set('Access-Control-Allow-Origin', '*');
			return newResp;
		}
		if (isSelfHosted && (isNextAsset || isStaticImage)) {
			const VERCEL_ORIGIN = env.MAIN_APP_URL || 'https://origin.refearnapp.com';
			const vpsRequest = new Request(`${VERCEL_ORIGIN}${url.pathname}${url.search}`, request);
			return await fetch(vpsRequest);
		}
		const origin = request.headers.get('Origin') || '*';
		const corsHeaders = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type',
		};
		const credentialedCorsHeaders = {
			'Access-Control-Allow-Origin': origin,
			'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type',
			'Access-Control-Allow-Credentials': 'true',
		};
		if (request.method === 'OPTIONS') {
			const isCredentialed = url.pathname === '/track-signup';
			return new Response(null, { headers: isCredentialed ? credentialedCorsHeaders : corsHeaders });
		}
		// --- GET ORG SETTINGS ---
		if (url.pathname === '/org') {
			const ua = request.headers.get('user-agent') || '';
			const isBot = BOT_REGEX.test(ua);
			if (isBot) {
				return new Response('Bot blocked', { status: 403, headers: corsHeaders });
			}
			const code = url.searchParams.get('code');
			if (!code) {
				return new Response('Missing code', { status: 400, headers: corsHeaders });
			}

			const org = await getOrgSettings(code, redis);
			if (!org) {
				return new Response('Not found', { status: 404, headers: corsHeaders });
			}

			const {
				cookieLifetimeValue,
				cookieLifetimeUnit,
				commissionType,
				commissionValue,
				commissionDurationValue,
				commissionDurationUnit,
				attributionModel,
				referralParam,
				currency,
			} = org;

			return new Response(
				JSON.stringify({
					cookieLifetimeValue: Number(cookieLifetimeValue),
					cookieLifetimeUnit,
					commissionType,
					commissionValue: Number(commissionValue),
					commissionDurationValue: Number(commissionDurationValue),
					commissionDurationUnit,
					attributionModel,
					referralParam,
					currency,
				}),
				{
					headers: { ...corsHeaders, 'Content-Type': 'application/json' },
				},
			);
		}

		// --- TRACK CLICK ---
		if (url.pathname === '/track' && request.method === 'POST') {
			const data = (await request.json()) as {
				ref: string;
				referrer?: string;
				userAgent?: string;
				url?: string;
				host?: string;
				browser?: string;
				os?: string;
				deviceType?: string;
			};
			const ua = data.userAgent || request.headers.get('user-agent') || '';
			const isBot = BOT_REGEX.test(ua);
			if (isBot) {
				return new Response(JSON.stringify({ success: false, reason: 'Bot excluded' }), {
					status: 403,
					headers: corsHeaders,
				});
			}
			const code = data.ref;
			if (!code) {
				return new Response('Missing ref', { status: 400, headers: corsHeaders });
			}

			const org = await getOrgSettings(code, redis);
			if (!org || !org.orgId) {
				return new Response(JSON.stringify({ success: false, reason: 'Invalid code' }), { status: 200, headers: corsHeaders });
			}
			const canTrack = shouldTrackRedis(org, isSelfHosted);

			if (!canTrack) {
				console.log('⛔ Tracking disabled for org metadata:', org.paymentType, org.expiresAt);
				return new Response(JSON.stringify({ success: false, reason: 'Tracking disabled' }), { status: 200, headers: corsHeaders });
			}
			// 🚀 THE HIGH-SCALE AGGREGATION ENGINE
			const now = new Date();
			const dateStr = now.toISOString().slice(0, 10);
			const hour = now.getUTCHours();
			const monthStr = now.toISOString().slice(0, 7);
			const cleanReferrer = beautifyReferrer(data.referrer);
			const cleanUrl = data.url ? data.url.split('?')[0] : 'unknown';
			const usageKey = `usage:total_clicks:${org.ownerId}:${monthStr}`;
			const aggKey = [
				code,
				org.orgId,
				dateStr,
				hour,
				data.host || 'unknown',
				cleanReferrer,
				data.deviceType || 'desktop',
				data.browser || 'unknown',
				data.os || 'unknown',
				cleanUrl,
			].join(':::');
			ctx.waitUntil(
				Promise.all([redis.hincrby('sync_batch', aggKey, 1), redis.incr(usageKey), redis.expire(usageKey, 5184000)]).then(() => {
					if (env.ENVIRONMENT === 'development') {
						console.log('🛠️ Dev Mode: Triggering instant sync...');
						return triggerWorkflow('*/10 * * * *', env);
					}
				}),
			);
			return new Response(
				JSON.stringify({
					success: true,
				}),
				{ headers: corsHeaders },
			);
		}
		// --- TRACK SIGNUP (LEAD) ---
		if (url.pathname === '/track-signup' && request.method === 'POST') {
			const body = (await request.json()) as { email: string; manualCookieData?: string };
			const { email, manualCookieData } = body;

			if (!email || !manualCookieData) {
				return new Response('Missing data', { status: 400, headers: credentialedCorsHeaders });
			}

			try {
				const buyerIp = request.headers.get('CF-Connecting-IP') || undefined;
				const affiliateData = JSON.parse(manualCookieData);
				if (buyerIp) {
					affiliateData.buyerIp = buyerIp;
				}
				const code = affiliateData.code;

				// Verify org exists
				const org = await getOrgSettings(code, redis);
				if (!org) return new Response('Org not found', { status: 404, headers: credentialedCorsHeaders });

				const dateStr = new Date().toISOString().slice(0, 10);
				const monthStr = new Date().toISOString().slice(0, 7);

				// Save to Redis for the Sync Cron
				ctx.waitUntil(
					Promise.all([
						redis.incr(`usage:total_signups:${org.ownerId}:${monthStr}`),
						redis.hincrby(`stats:${org.orgId}:${dateStr}`, 'signups', 1),
						redis.sadd(`sync:leads:${org.orgId}:${dateStr}`, `${email.toLowerCase()}:::${code}`),
					]).then(() => {
						if (env.ENVIRONMENT === 'development') {
							console.log('🛠️ Dev Mode: Triggering instant lead sync...');
							return triggerWorkflow('*/10 * * * *', env);
						}
					}),
				);

				// Just return success, no Set-Cookie header needed!
				return new Response(JSON.stringify({ success: true, ...(buyerIp ? { buyerIp } : {}) }), {
					headers: { ...credentialedCorsHeaders, 'Content-Type': 'application/json' },
				});
			} catch (e) {
				return new Response('Sync error', { status: 500, headers: credentialedCorsHeaders });
			}
		}
		if (url.pathname === '/health') {
			const secret = request.headers.get('x-internal-secret');
			if (secret !== env.INTERNAL_SECRET) {
				return new Response('Unauthorized', { status: 401 });
			}

			const type = url.searchParams.get('type');

			if (type === 'sync') {
				// We pass a mock event object to trick the handler
				await handleScheduled({ cron: '*/10 * * * *' }, env, ctx);
				return new Response('Sync triggered manually', { status: 200 });
			}

			if (type === 'seed') {
				await handleScheduled({ cron: '0 0 * * *' }, env, ctx);
				return new Response('Currency seed triggered manually', { status: 200 });
			}

			if (type === 'payouts') {
				const res = await fetch(`${VERCEL_ORIGIN}/api/internal/auto-payouts`, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						'x-internal-secret': env.INTERNAL_SECRET,
					},
				});
				return new Response(await res.text(), { status: res.status });
			}
			if (type === 'backup') {
				const res = await triggerDbBackup(env);
				return new Response(res.ok ? 'Backup dispatched' : 'Backup dispatch failed', {
					status: res.ok ? 200 : res.status,
				});
			}

			return new Response('System Live. Use ?type=sync|seed to test.', { status: 200 });
		}
		const headers = new Headers(request.headers);
		headers.set('host', PRIMARY_HOST);
		headers.set('x-forwarded-host', PRIMARY_HOST);
		headers.set('x-forwarded-proto', 'https');
		const newRequest = new Request(`${VERCEL_ORIGIN}${url.pathname}${url.search}`, {
			method: request.method,
			headers: headers,
			body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : null,
			redirect: 'manual',
		});

		return await fetch(newRequest);
	},
	async scheduled(event: any, env: any, ctx: any) {
		ctx.waitUntil(handleScheduled(event, env, ctx));
	},
};
