import { describe, expect, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { ABACATEPAY_SHARED_KEY } from '@abacatepay/adapters/webhooks';
import { Elysia } from 'elysia';
import { Webhooks } from '../src';

const sign = (raw: string) =>
	createHmac('sha256', ABACATEPAY_SHARED_KEY).update(raw).digest('base64');

const mockContext = ({
	webhookSecret,
	signature,
	raw,
	body,
}: {
	webhookSecret?: string;
	signature?: string;
	raw?: string;
	body?: unknown;
}) => {
	const headers = signature ? { 'x-webhook-signature': signature } : {};
	const text = async () => raw ?? '';

	return { query: { webhookSecret }, headers, request: { text }, body };
};

describe('Webhooks', () => {
	test('never throws on a missing secret, resolves { ok: false } instead', () => {
		const result = Webhooks({});

		expect(result.ok).toBe(false);
		expect(result.handler).toBeNull();
		if (result.ok) return;
		expect(result.error).toContain('secret');
	});

	test('rejects a mismatched webhookSecret query param', async () => {
		const { ok, handler } = Webhooks({ secret: 'whsec_test' });
		if (!ok) throw new Error('expected ok');

		const result = (await handler(
			mockContext({ webhookSecret: 'wrong' }) as never,
		)) as { code: number };

		expect(result.code).toBe(401);
	});

	test('rejects an invalid signature', async () => {
		const { ok, handler } = Webhooks({ secret: 'whsec_test' });
		if (!ok) throw new Error('expected ok');

		const result = (await handler(
			mockContext({
				webhookSecret: 'whsec_test',
				signature: 'bogus',
				raw: '{}',
			}) as never,
		)) as { code: number };

		expect(result.code).toBe(401);
	});

	test('dispatches a validly signed event', async () => {
		let dispatched = false;

		const { ok, handler } = Webhooks({
			secret: 'whsec_test',
			onPayoutCompleted() {
				dispatched = true;
			},
		});
		if (!ok) throw new Error('expected ok');

		const event = {
			id: 'log_1',
			event: 'payout.completed',
			apiVersion: 2,
			devMode: false,
			data: {
				withdraw: {
					id: 'tran_1',
					amount: 1000,
					status: 'COMPLETE',
					method: 'PIX',
					platformFee: 80,
					receiptUrl: null,
					externalId: null,
					createdAt: new Date().toISOString(),
					updatedAt: new Date().toISOString(),
					endToEndIdentifier: null,
				},
			},
		};
		const raw = JSON.stringify(event);

		await handler(
			mockContext({
				webhookSecret: 'whsec_test',
				signature: sign(raw),
				raw,
				body: event,
			}) as never,
		);

		expect(dispatched).toBe(true);
	});
});

const secret = `whsec_${Buffer.from('0123456789abcdef0123456789abcdef').toString('base64')}`;

const withdraw = {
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
};

const standardDelivery = () => {
	const body = JSON.stringify({
		type: 'payout.completed',
		timestamp: '2027-03-01T12:00:00.000Z',
		apiVersion: 2,
		devMode: false,
		data: { withdraw },
	});
	const timestamp = String(Math.floor(Date.now() / 1000));
	const signature = createHmac(
		'sha256',
		Buffer.from(secret.slice('whsec_'.length), 'base64'),
	)
		.update(`log_9.${timestamp}.${body}`)
		.digest('base64');

	return {
		body,
		headers: {
			'content-type': 'application/json',
			'webhook-id': 'log_9',
			'webhook-timestamp': timestamp,
			'webhook-signature': `v1,${signature}`,
		},
	};
};

const legacyDelivery = () => {
	const body = JSON.stringify({
		id: 'log_1',
		event: 'payout.completed',
		apiVersion: 2,
		devMode: false,
		data: { withdraw },
	});

	return {
		body,
		headers: {
			'content-type': 'application/json',
			'x-webhook-signature': sign(body),
		},
	};
};

describe('inside a real Elysia app', () => {
	const url = 'http://localhost/webhooks';
	const legacyUrl = `${url}?webhookSecret=${encodeURIComponent(secret)}`;

	const send = async (
		to: string,
		delivery: { body: string; headers: Record<string, string> },
	) => {
		const ids: string[] = [];
		const { ok, handler } = Webhooks({
			secret,
			onPayoutCompleted: ({ id }) => ids.push(id),
		});
		if (!ok) throw new Error('expected ok');

		const app = new Elysia().post('/webhooks', handler);
		const response = await app.handle(
			new Request(to, { method: 'POST', ...delivery }),
		);

		return { status: response.status, ids };
	};

	test('accepts a legacy delivery', async () => {
		expect(await send(legacyUrl, legacyDelivery())).toEqual({
			status: 200,
			ids: ['log_1'],
		});
	});

	test('accepts a Standard Webhooks delivery', async () => {
		expect(await send(url, standardDelivery())).toEqual({
			status: 200,
			ids: ['log_9'],
		});
	});

	test('refuses a forged Standard Webhooks delivery', async () => {
		const { body, headers } = standardDelivery();

		expect(
			await send(url, { body: body.replace('1000', '9000'), headers }),
		).toEqual({ status: 401, ids: [] });
	});
});
