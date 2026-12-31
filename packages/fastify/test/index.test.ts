import { describe, expect, test } from 'bun:test';
import { createHmac } from 'node:crypto';
import { ABACATEPAY_SHARED_KEY } from '@abacatepay/adapters/webhooks';
import { fastify } from 'fastify';
import { Webhooks } from '../src';

const sign = (raw: string) =>
	createHmac('sha256', ABACATEPAY_SHARED_KEY).update(raw).digest('base64');

const mockReply = () => {
	const reply = {
		statusCode: 0,
		body: undefined as unknown,
		status(code: number) {
			reply.statusCode = code;
			return reply;
		},
		send(body?: unknown) {
			reply.body = body;
			return reply;
		},
	};
	return reply;
};

describe('Webhooks', () => {
	test('never throws on a missing secret, resolves { ok: false } instead', () => {
		const result = Webhooks({});

		expect(result.ok).toBe(false);
		expect(result.handler).toBeNull();
		if (result.ok) return;
		expect(result.error).toContain('secret');
	});

	test('rejects a mismatched webhookSecret query param with 401', async () => {
		const { ok, handler } = Webhooks({ secret: 'whsec_test' });
		if (!ok) throw new Error('expected ok');

		const reply = mockReply();
		await handler(
			{ query: { webhookSecret: 'wrong' }, headers: {} } as never,
			reply as never,
		);

		expect(reply.statusCode).toBe(401);
	});

	test('returns 400 on a malformed JSON body instead of throwing', async () => {
		const { ok, handler } = Webhooks({ secret: 'whsec_test' });
		if (!ok) throw new Error('expected ok');

		const body = '{not valid json';
		const reply = mockReply();
		await handler(
			{
				query: { webhookSecret: 'whsec_test' },
				headers: { 'x-webhook-signature': sign(body) },
				body,
			} as never,
			reply as never,
		);

		expect(reply.statusCode).toBe(400);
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

		const body = JSON.stringify({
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
		});

		const reply = mockReply();
		await handler(
			{
				query: { webhookSecret: 'whsec_test' },
				headers: { 'x-webhook-signature': sign(body) },
				body,
			} as never,
			reply as never,
		);

		expect(reply.statusCode).toBe(204);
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

describe('Standard Webhooks', () => {
	test('dispatches a delivery without the webhookSecret query param', async () => {
		const ids: string[] = [];
		const { ok, handler } = Webhooks({
			secret,
			onPayoutCompleted: ({ id }) => ids.push(id),
		});
		if (!ok) throw new Error('expected ok');

		const { body, headers } = standardDelivery();
		const app = fastify();
		app.addContentTypeParser(
			'application/json',
			{ parseAs: 'string' },
			(_req, raw, done) => done(null, raw),
		);
		app.post('/webhooks', handler);

		const res = await app.inject({
			method: 'POST',
			url: '/webhooks',
			headers,
			payload: body,
		});

		expect(res.statusCode).toBe(204);
		expect(ids).toEqual(['log_9']);
	});
});
