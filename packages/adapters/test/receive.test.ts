import { describe, expect, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { ABACATEPAY_SHARED_KEY, receive } from '../src/webhooks';

const WHSEC = `whsec_${Buffer.from('0123456789abcdef0123456789abcdef').toString('base64')}`;
const PLAIN = 'um-secret-em-texto-com-32-caracteres';

const data = {
	withdraw: {
		id: 'tran_1',
		amount: 1000,
		status: 'COMPLETE',
		method: 'PIX',
		platformFee: 80,
		receiptUrl: null,
		externalId: null,
		createdAt: '2027-03-01T12:00:00.000Z',
		updatedAt: '2027-03-01T12:00:00.000Z',
		endToEndIdentifier: null,
	},
};

const standardBody = JSON.stringify({
	type: 'payout.completed',
	timestamp: '2027-03-01T12:00:00.000Z',
	apiVersion: 2,
	devMode: false,
	data,
});

const legacyBody = JSON.stringify({
	id: 'log_1',
	event: 'payout.completed',
	apiVersion: 2,
	devMode: false,
	data,
});

const keyOf = (secret: string) =>
	secret.startsWith('whsec_')
		? Buffer.from(secret.slice('whsec_'.length), 'base64')
		: Buffer.from(secret);

const standard = (secret: string, { age = 0, raw = standardBody } = {}) => {
	const timestamp = String(Math.floor(Date.now() / 1000) - age);

	return {
		'webhook-id': 'log_9',
		'webhook-timestamp': timestamp,
		'webhook-signature': `v1,${createHmac('sha256', keyOf(secret))
			.update(`log_9.${timestamp}.${raw}`)
			.digest('base64')}`,
	} as Record<string, string>;
};

const deliver = (
	raw: unknown,
	headers: Record<string, string>,
	secret: string,
	webhookSecret?: string,
) => receive({ raw, webhookSecret, header: (name) => headers[name] }, secret);

describe('receive, Standard Webhooks', () => {
	for (const [name, secret] of [
		['whsec_', WHSEC],
		['plain text', PLAIN],
	] as const)
		test(`accepts a ${name} secret and answers the legacy event shape`, () => {
			const received = deliver(standardBody, standard(secret), secret);

			expect(received.ok).toBe(true);
			if (!received.ok) return;
			expect(received.data).toMatchObject({
				id: 'log_9',
				event: 'payout.completed',
				data,
			});
		});

	test('accepts when one of several signatures matches', () => {
		const headers = standard(WHSEC);
		headers['webhook-signature'] = `v1,AAAA ${headers['webhook-signature']}`;

		expect(deliver(standardBody, headers, WHSEC).ok).toBe(true);
	});

	test('refuses another secret, a changed body and an old timestamp', () => {
		for (const received of [
			deliver(standardBody, standard(PLAIN), WHSEC),
			deliver(`${standardBody} `, standard(WHSEC), WHSEC),
			deliver(standardBody, standard(WHSEC, { age: 301 }), WHSEC),
			deliver(standardBody, standard('whsec_'), 'whsec_'),
		])
			expect(received).toEqual({
				ok: false,
				status: 401,
				error: 'Invalid signature',
			});
	});

	test('does not fall back to the legacy check when the signature is wrong', () => {
		const headers = {
			...standard(PLAIN),
			'x-webhook-signature': createHmac('sha256', ABACATEPAY_SHARED_KEY)
				.update(standardBody)
				.digest('base64'),
		};

		expect(deliver(standardBody, headers, WHSEC).ok).toBe(false);
	});

	test('refuses a signed body that is not an object', () => {
		expect(
			deliver('null', standard(WHSEC, { raw: 'null' }), WHSEC),
		).toMatchObject({ ok: false, status: 400 });
	});
});

describe('receive, legacy', () => {
	const headers = {
		'x-webhook-signature': createHmac('sha256', ABACATEPAY_SHARED_KEY)
			.update(legacyBody)
			.digest('base64'),
	};

	test('accepts the secret in the URL with the platform signature', () => {
		expect(deliver(legacyBody, headers, PLAIN, PLAIN).ok).toBe(true);
	});

	test('refuses without the secret: the platform key is public', () => {
		expect(deliver(legacyBody, headers, PLAIN)).toEqual({
			ok: false,
			status: 401,
			error: 'Unauthorized',
		});
	});
});
