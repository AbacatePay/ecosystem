import {
	dispatch,
	receive,
	type WebhookOptions,
} from '@abacatepay/adapters/webhooks';
import { type Context, status } from 'elysia';

export { version } from './version.js';

export type WebhooksHandler = (context: Context) => Promise<unknown>;

/**
 * Result of {@link Webhooks}. Never throws — a missing secret resolves to
 * `{ ok: false, error }` instead.
 */
export type WebhooksResult =
	| { ok: true; error: null; handler: WebhooksHandler }
	| { ok: false; error: string; handler: null };

/**
 * A simple utility which resolves incoming webhook payloads by signing the webhook secret properly.
 * @param options Options to use
 */
export const Webhooks = (options: WebhookOptions): WebhooksResult => {
	if (!options.secret)
		return { ok: false, error: 'Webhook secret is missing.', handler: null };

	return {
		ok: true,
		error: null,
		handler: async (context: Context) => {
			const received = receive(
				{
					raw: await context.request.text(),
					webhookSecret: context.query.webhookSecret,
					header: (name) => context.headers[name],
				},
				options.secret,
			);

			if (!received.ok)
				return status(received.status, { error: received.error });

			await dispatch(received.data, options);
		},
	};
};
