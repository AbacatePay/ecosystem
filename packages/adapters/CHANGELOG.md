# Changelog

All notable changes to `@abacatepay/adapters` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2.3.0] - 2026-12-31

### Fixed

- `pix_key.received` and `pix_key.refunded` reach a handler. They were answered with 400, which AbacatePay does not retry, and the events were lost. Requires `@abacatepay/zod` `^2.2.0`.

### Added

- `onPixKeyReceived` and `onPixKeyRefunded` handlers.

## [2.2.0] - 2026-12-31

### Added

- `receive()` authenticates and parses a delivery in either format: Standard Webhooks (`webhook-id`, `webhook-timestamp` and `webhook-signature`), used by webhooks created from 2027-03-01 09:00 (Brasília), or the legacy one. A Standard Webhooks body reaches the handlers in the legacy shape: `event` is its `type` and `id` is the `webhook-id` header.
- `verifyStandard()` checks a Standard Webhooks signature, and refuses a `webhook-timestamp` more than 5 minutes away.

## [2.1.0] - 2026-10-12

### Fixed

- `parse()` accepts the webhooks AbacatePay sends. It rejected every real `checkout.completed`, `transparent.completed`, `payout.*`, `subscription.plan_changed` and `subscription.payment_failed`, so the framework adapters answered 400 and the events were lost. Requires `@abacatepay/zod` `^2.1.0`.
- `subscription.plan_changed` and `subscription.payment_failed` reach a handler: `dispatch()` had no case for them, not even `onPayload`.

### Added

- `onSubscriptionPlanChanged` and `onSubscriptionPaymentFailed` handlers.

### Changed

- Handler payloads are typed with the real event shapes instead of `Record<string, unknown>` data, so handler code may need adjustments.

### Deprecated

- `onCheckoutLost` and `onTransparentLost`: AbacatePay never sends `checkout.lost` or `transparent.lost`.

## [2.0.3] - 2026-07-27

### Fixed

- Declaration files (`.d.ts`) are now bundled into a single self-contained file per entrypoint (via `dts-bundle-generator`), same as the `.js` output already was. Any TypeScript consumer using `moduleResolution: "nodenext"`/`"node16"` would get `error TS2834: Relative import paths need explicit file extensions` from the unbundled `.d.ts` output the earlier `.js`-bundling fix never touched. `@abacatepay/zod` stays as a real `import` in the bundled declaration, not inlined.

## [2.0.2] - 2026-07-27

### Changed

- The build no longer inlines `@abacatepay/zod`'s full runtime into `dist` — it's now a real `import` resolved via `node_modules` at install time. `webhooks/index.js` dropped from ~500KB to ~2.6KB. No behavior change; `@abacatepay/zod` was already listed as a real `dependency`.

## [2.0.1] - 2026-07-27

### Fixed

- Package now bundles with `bun build` instead of emitting raw `tsc` output. `@abacatepay/adapters/webhooks` failed with `ERR_MODULE_NOT_FOUND` transitively, because it imports `@abacatepay/zod` at runtime (not just for types) and that package had the same bug.

## [2.0.0] - 2026-07-27

### Changed

- **Breaking:** `WebhookOptions` and `dispatch()` updated to the corrected v2 event taxonomy:
  - `onPayoutDone` → `onPayoutCompleted`
  - `onBillingPaid` split into `onCheckoutCompleted` and `onTransparentCompleted` (checkout and transparent charges have distinct completion payloads in v2)
  - Added handlers for every other documented v2 event: `onCheckoutRefunded`/`Disputed`/`Lost`, `onTransparentRefunded`/`Disputed`/`Lost`, `onSubscriptionCompleted`/`Cancelled`/`Renewed`/`TrialStarted`, `onTransferCompleted`/`Failed`. These are tagged `@unstable` since AbacatePay doesn't document their payload shape yet.
