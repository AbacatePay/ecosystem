import { WebhookEvent } from '@abacatepay/zod/v2';

export const parse = (
	value: unknown,
): ReturnType<typeof WebhookEvent.safeParse> => WebhookEvent.safeParse(value);

export { dispatch } from './dispatch';
export {
	type ReceivedWebhook,
	receive,
	type WebhookDelivery,
} from './receive';
export {
	ABACATEPAY_SHARED_KEY,
	type StandardWebhookHeaders,
	verify,
	verifyStandard,
} from './signature';

export * from './types';
