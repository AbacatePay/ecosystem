import { createHmac, timingSafeEqual } from 'node:crypto';

export const ABACATEPAY_SHARED_KEY =
	't9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';

export const verify = (raw: string, signature: string) => {
	const bodyBuffer = Buffer.from(raw, 'utf8');

	const expectedSig = createHmac('sha256', ABACATEPAY_SHARED_KEY)
		.update(bodyBuffer)
		.digest('base64');

	const A = Buffer.from(expectedSig);
	const B = Buffer.from(signature);

	return A.length === B.length && timingSafeEqual(A, B);
};

/**
 * Headers of a Standard Webhooks delivery (https://www.standardwebhooks.com).
 */
export interface StandardWebhookHeaders {
	/** Content of the `webhook-id` header. */
	id: string;
	/** Content of the `webhook-timestamp` header (Unix seconds of this attempt). */
	timestamp: string;
	/** Content of the `webhook-signature` header (`v1,<base64>`, space-separated when there are several). */
	signature: string;
}

const WHSEC_PREFIX = 'whsec_';
const TOLERANCE_IN_SECONDS = 300;

/**
 * Verify a Standard Webhooks delivery: HMAC-SHA256 of `${id}.${timestamp}.${raw}` keyed with the secret
 * of the webhook. After `whsec_` the secret is base64, otherwise its UTF-8 bytes are the key.
 */
export const verifyStandard = (
	raw: string,
	{ id, timestamp, signature }: StandardWebhookHeaders,
	secret: string,
) => {
	const seconds = Number(timestamp);

	if (!Number.isInteger(seconds)) return false;
	if (Math.abs(Math.floor(Date.now() / 1000) - seconds) > TOLERANCE_IN_SECONDS)
		return false;

	const key = secret.startsWith(WHSEC_PREFIX)
		? Buffer.from(secret.slice(WHSEC_PREFIX.length), 'base64')
		: Buffer.from(secret, 'utf8');

	// An empty key would let anyone sign.
	if (!key.length) return false;

	const expected = createHmac('sha256', key)
		.update(`${id}.${timestamp}.${raw}`)
		.digest();

	return signature.split(' ').some((entry) => {
		const [scheme, value] = entry.split(',');

		if (scheme !== 'v1' || !value) return false;

		const received = Buffer.from(value, 'base64');

		return (
			received.length === expected.length && timingSafeEqual(received, expected)
		);
	});
};
