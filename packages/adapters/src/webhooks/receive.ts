import { timingSafeEqual } from 'node:crypto';
import { WebhookEvent } from '@abacatepay/zod/v2';
import { verify, verifyStandard } from './signature';

/**
 * What a framework adapter reads from the request.
 */
export interface WebhookDelivery {
	/** Raw body, exactly as it arrived. Anything but a string is refused. */
	raw: unknown;
	/** The `webhookSecret` query parameter, sent only by the legacy format. */
	webhookSecret: unknown;
	/** Reads a request header by its lowercase name. */
	header(name: string): unknown;
}

export type ReceivedWebhook =
	| { ok: true; data: WebhookEvent }
	| { ok: false; status: 400 | 401; error: string };

const refuse = (status: 400 | 401, error: string): ReceivedWebhook => ({
	ok: false,
	status,
	error,
});

const same = (a: string, b: string) => {
	const A = Buffer.from(a);
	const B = Buffer.from(b);

	return A.length === B.length && timingSafeEqual(A, B);
};

/** A Standard Webhooks body in the legacy shape, so handlers receive the same event in both formats. */
const fromStandard = (body: unknown, id: string) => {
	if (typeof body !== 'object' || body === null || !('type' in body))
		return body;

	const { type, ...rest } = body;

	return { ...rest, id, event: type };
};

/**
 * Authenticates and parses a delivery in either format: Standard Webhooks (`webhook-id`,
 * `webhook-timestamp` and `webhook-signature` headers) or the legacy one (`?webhookSecret=` and
 * `X-Webhook-Signature`).
 */
export const receive = (
	{ raw, webhookSecret, header }: WebhookDelivery,
	secret: string,
): ReceivedWebhook => {
	const standardSignature = header('webhook-signature');
	const isStandard = typeof standardSignature === 'string';
	const id = header('webhook-id');

	if (isStandard) {
		const timestamp = header('webhook-timestamp');

		if (typeof id !== 'string' || typeof timestamp !== 'string')
			return refuse(400, 'Missing signature');
		if (typeof raw !== 'string') return refuse(400, 'Invalid raw body');
		if (
			!verifyStandard(
				raw,
				{ id, timestamp, signature: standardSignature },
				secret,
			)
		)
			return refuse(401, 'Invalid signature');
	} else {
		if (typeof webhookSecret !== 'string' || !same(webhookSecret, secret))
			return refuse(401, 'Unauthorized');

		const signature = header('x-webhook-signature');

		if (typeof signature !== 'string' || !signature)
			return refuse(400, 'Missing signature');
		if (typeof raw !== 'string') return refuse(400, 'Invalid raw body');
		if (!verify(raw, signature)) return refuse(401, 'Invalid signature');
	}

	let body: unknown;

	try {
		body = JSON.parse(raw);
	} catch {
		return refuse(400, 'Invalid JSON');
	}

	const { data, success } = WebhookEvent.safeParse(
		isStandard ? fromStandard(body, id as string) : body,
	);

	return success ? { ok: true, data } : refuse(400, 'Invalid payload');
};
