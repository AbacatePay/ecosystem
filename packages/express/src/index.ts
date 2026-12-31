import {
	dispatch,
	receive,
	type WebhookOptions,
} from '@abacatepay/adapters/webhooks';
import type { Request, Response } from 'express';

const NO_CONTENT_STATUS_CODE = 204;

export { version } from './version.js';

export type WebhooksHandler = (
	req: Request,
	res: Response,
) => Promise<Response>;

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
		handler: async (req: Request, res: Response) => {
			const received = receive(
				{
					raw: Buffer.isBuffer(req.body) ? req.body.toString('utf8') : null,
					webhookSecret: req.query.webhookSecret,
					header: (name) => req.headers[name],
				},
				options.secret,
			);

			if (!received.ok)
				return res.status(received.status).json({ error: received.error });

			await dispatch(received.data, options);

			return res.status(NO_CONTENT_STATUS_CODE).send();
		},
	};
};
