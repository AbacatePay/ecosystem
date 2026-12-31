import {
	dispatch,
	receive,
	type WebhookOptions,
} from '@abacatepay/adapters/webhooks';

const NO_CONTENT = 204;

export { version } from './version.js';

export type WebhooksHandler = (req: Request) => Promise<Response>;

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
		handler: async (req: Request): Promise<Response> => {
			const received = receive(
				{
					raw: await req.text(),
					webhookSecret: new URL(req.url).searchParams.get('webhookSecret'),
					header: (name) => req.headers.get(name),
				},
				options.secret,
			);

			if (!received.ok)
				return new Response(JSON.stringify({ error: received.error }), {
					status: received.status,
				});

			await dispatch(received.data, options);

			return new Response(null, { status: NO_CONTENT });
		},
	};
};
