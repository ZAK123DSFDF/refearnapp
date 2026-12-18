import { describe, it, expect } from 'vitest';
import { beautifyReferrer } from '../src/beautifyReferrer';
import { shouldTrackRedis } from '../src/shouldTrackRedis';
import type { RedisLinkMetadata } from '../src/redisLinkMetadata';

const baseOrg: RedisLinkMetadata = {
	orgId: 'org_1',
	ownerId: 'user_1',
	planType: 'PRO',
	paymentType: 'SUBSCRIPTION',
	expiresAt: null,
	name: 'Acme',
	websiteUrl: 'acme.test',
	referralParam: 'ref',
	cookieLifetimeValue: '30',
	cookieLifetimeUnit: 'day',
	commissionType: 'PERCENTAGE',
	commissionValue: '30',
	commissionDurationValue: '30',
	commissionDurationUnit: 'day',
	attributionModel: 'LAST_CLICK',
	currency: 'USD',
};

describe('beautifyReferrer', () => {
	it.each([
		[undefined, 'direct'],
		['direct', 'direct'],
		['https://t.co/abc123', 'x.com'],
		['https://l.facebook.com/l.php?u=1', 'facebook.com'],
		['https://www.google.com/search?q=test', 'google.com'],
		['https://blog.example.com/posts/1', 'blog.example.com'],
	])('%j → %s', (input, expected) => {
		expect(beautifyReferrer(input)).toBe(expected);
	});
});

describe('shouldTrackRedis', () => {
	it('always tracks when self-hosted', () => {
		expect(shouldTrackRedis({ ...baseOrg, expiresAt: '2020-01-01T00:00:00Z' }, true)).toBe(true);
	});

	it('always tracks ONE-TIME purchases', () => {
		expect(shouldTrackRedis({ ...baseOrg, paymentType: 'ONE-TIME', expiresAt: '2020-01-01T00:00:00Z' }, false)).toBe(true);
	});

	it("tracks SUBSCRIPTION when expiresAt is null or 'null' or in the future", () => {
		expect(shouldTrackRedis({ ...baseOrg, expiresAt: null }, false)).toBe(true);
		expect(shouldTrackRedis({ ...baseOrg, expiresAt: 'null' }, false)).toBe(true);
		expect(shouldTrackRedis({ ...baseOrg, expiresAt: new Date(Date.now() + 60_000).toISOString() }, false)).toBe(true);
	});

	it('stops tracking expired SUBSCRIPTION', () => {
		expect(shouldTrackRedis({ ...baseOrg, expiresAt: new Date(Date.now() - 60_000).toISOString() }, false)).toBe(false);
	});
});
