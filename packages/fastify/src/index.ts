import {
	dispatch,
	receive,
	type WebhookOptions,
} from '@abacatepay/adapters/webhooks';
import type { FastifyReply, FastifyRequest } from 'fastify';

const NO_CONTENT_STATUS_CODE = 204;

export { version } from './version.js';

export type WebhooksHandler = (
	req: FastifyRequest,
	reply: FastifyReply,
) => Promise<FastifyReply>;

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
		handler: async (req: FastifyRequest, reply: FastifyReply) => {
			const { webhookSecret } = req.query as Record<string, string | undefined>;

			const received = receive(
				{
					raw: req.body,
					webhookSecret,
					header: (name) => req.headers[name],
				},
				options.secret,
			);

			if (!received.ok)
				return reply.status(received.status).send({ error: received.error });

			await dispatch(received.data, options);

			return reply.status(NO_CONTENT_STATUS_CODE).send();
		},
	};
};
