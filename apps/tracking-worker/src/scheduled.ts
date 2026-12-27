// apps/tracking-worker/src/index.ts
import { Redis } from '@upstash/redis/cloudflare';

export async function handleScheduled(event: any, env: any, ctx: any) {
	const redis = Redis.fromEnv(env);
	const now = new Date();
	const minute = now.getUTCMinutes();
	const hour = now.getUTCHours();

	// 1. STATS SYNC LOGIC (Runs every 10 mins as part of the main cron)
	// We check for data first to save Upstash Workflow costs
	const [clickExists, leadKeys] = await Promise.all([redis.exists('sync_batch'), redis.scan(0, { match: 'sync:leads:*', count: 1 })]);

	const hasLeads = leadKeys[1].length > 0;

	if (clickExists || hasLeads) {
		console.log('📦 Data found! Triggering Workflow...');
		ctx.waitUntil(triggerWorkflow('*/10 * * * *', env));
	} else {
		console.log('😴 No data to sync. Skipping Sync Workflow.');
	}

	// 2. INVOICE HEALING LOGIC (Runs once an hour)
	// Since the cron is every 10 mins, this hits exactly once at the top of the hour (minute 0)
	if (minute < 10) {
		console.log('🩹 Hourly Check: Triggering Invoice Healing...');
		ctx.waitUntil(
			fetch(`${env.MAIN_APP_URL}/api/internal/heal-invoices`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'x-internal-secret': env.INTERNAL_SECRET,
				},
			})
				.then((res) => {
					if (!res.ok) console.error('❌ Heal API failed:', res.status);
				})
				.catch((err) => console.error('❌ Heal API Error:', err)),
		);
	}

	// 3. MIDNIGHT TASK (Runs once a day)
	// Hits during the 00:00 trigger
	if (hour === 0 && minute < 10) {
		console.log('🌙 Midnight Check: Triggering Seed Workflow...');
		ctx.waitUntil(triggerWorkflow('0 0 * * *', env));

		// 4. AUTO-PAYOUT CHECK (Runs once a day at 00:00 UTC; DB checks nextPayoutAt <= NOW())
		console.log('💸 Daily Check: Triggering Auto-Payouts...');
		ctx.waitUntil(
			fetch(`${env.MAIN_APP_URL}/api/internal/auto-payouts`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'x-internal-secret': env.INTERNAL_SECRET,
				},
			})
				.then((res) => {
					if (!res.ok) console.error('❌ Auto-payout API failed:', res.status);
				})
				.catch((err) => console.error('❌ Auto-payout API Error:', err)),
		);
	}
	if (hour === 2 && minute < 10) {
		if (env.GITHUB_BACKUP_TOKEN && env.GITHUB_BACKUP_REPO) {
			console.log('💾 Daily Check: Triggering DB Backup Workflow...');
			ctx.waitUntil(triggerDbBackup(env).catch((err) => console.error('❌ DB Backup trigger Error:', err)));
		} else {
			console.log('ℹ️ DB Backup skipped (GITHUB_BACKUP_TOKEN or GITHUB_BACKUP_REPO not set).');
		}
	}
}

export async function triggerWorkflow(cron: string, env: any) {
	const res = await fetch(`${env.MAIN_APP_URL}/api/workflows/sync`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'x-internal-secret': env.INTERNAL_SECRET,
		},
		body: JSON.stringify({ cron }),
	});
	console.log('🔁 Workflow trigger:', res.status, (await res.text()).slice(0, 300));
	return res;
}

export async function triggerDbBackup(env: any) {
	const res = await fetch(`https://api.github.com/repos/${env.GITHUB_BACKUP_REPO}/actions/workflows/backup.yml/dispatches`, {
		method: 'POST',
		headers: {
			Accept: 'application/vnd.github+json',
			Authorization: `Bearer ${env.GITHUB_BACKUP_TOKEN}`,
			'X-GitHub-Api-Version': '2022-11-28',
			// GitHub API returns 403 without a User-Agent header
			'User-Agent': 'refearnapp-tracking-worker',
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({
			ref: env.GITHUB_BACKUP_REF || 'main',
		}),
	});

	if (!res.ok) {
		console.error('❌ DB Backup dispatch failed:', res.status, (await res.text()).slice(0, 300));
	} else {
		console.log('✅ DB Backup workflow dispatched');
	}
	return res;
}
