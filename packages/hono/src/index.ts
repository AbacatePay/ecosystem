import {
	dispatch,
	receive,
	type WebhookOptions,
} from '@abacatepay/adapters/webhooks';
import type { Context } from 'hono';

const NO_CONTENT_STATUS_CODE = 204;

export { version } from './version.js';

export type WebhooksHandler = (ctx: Context) => Promise<Response>;

/**
 * Result of {@link Webhooks}. Never throws — a missing secret resolves to
 * `{ ok: false, error }` instead.
 */
export type WebhooksResult =
	| { ok: true; error: null; handler: WebhooksHandler }
	| { ok: false; error: string; handler: null };

export const Webhooks = (options: WebhookOptions): WebhooksResult => {
	if (!options.secret)
		return { ok: false, error: 'Webhook secret is missing.', handler: null };

	return {
		ok: true,
		error: null,
		handler: async (ctx: Context) => {
			const received = receive(
				{
					raw: await ctx.req.text(),
					webhookSecret: ctx.req.query('webhookSecret'),
					header: (name) => ctx.req.header(name),
				},
				options.secret,
			);

			if (!received.ok)
				return ctx.json({ error: received.error }, received.status);

			await dispatch(received.data, options);

			return ctx.body(null, NO_CONTENT_STATUS_CODE);
		},
	};
};
