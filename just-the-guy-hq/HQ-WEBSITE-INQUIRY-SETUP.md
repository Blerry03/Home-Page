# Website inquiries — staged only, not connected
The current public [contact page](https://www.justtheguyguttersandexteriors.com/contact) has a provider-managed form with First Name, Last Name, Email, Phone, and Message. Its existing email behavior is unchanged. Do not submit the real form to test this preview.

The form HTML appears to use Duda's managed contact-form widget. [Duda's official contact-form instructions](https://support.duda.co/hc/en-us/articles/26519262638615-Widgets-Contact-Forms) document a server-to-server JSON webhook integration: Submission Date, Form Title and the configured field labels. This does not establish that the Townsquare-managed account provides the necessary editor permission. Ask the site administrator to verify availability; no live form setting has been changed.

## Required fields for the next form version
Name, email, phone, service address and a description of work are all required. The current public form is unchanged. Before connecting, add a required **Service Address** field (street, city, state, ZIP), require email and phone, and label the description **Description of Work** or keep the existing **Message** label. Keep the submitted service address separate from mailing/contact details. Older HQ records may have no address; do not invent one.

## Staging requirements
1. Apply `supabase/upgrade-website-inquiries-v10.sql` after v9, then apply `supabase/upgrade-inquiry-service-address-v12.sql`, only in a verified isolated test workspace and execute the local test. This migration creates a private office inquiry inbox; service-only ingestion. The existing preview protection must stay enabled.
2. Use only a formally authorized HTTPS endpoint that is reachable by the provider. The current protected Vercel preview is not yet a public integration endpoint. Do not switch off preview protection or publish automatically.
3. For a real approved deployment, configure the intended HQ organization UUID as `HQ_WEBSITE_INTAKE_ORG_ID` in the **server-only** environment. Set `HQ_WEBSITE_INTAKE_ENABLED=true` only after testing, verifying authorization and confirming the destination workspace. Existing Supabase server credentials remain server-only. Never add these secrets to website JavaScript, NEXT_PUBLIC variables, source code, or screenshots.
4. Keep current contact-form email notification in place. Website inquiry ingestion is an additional internal record only; HQ sends no automatic messages or customer confirmations.

## Recommended authenticated relay
A provider-approved server-side relay (not browser JS) sends one event with an immutable provider submission ID. Use `POST /api/inquiries/intake` and `Content-Type: application/json`. Configure a generated random secret of at least 32 bytes as server env `HQ_WEBSITE_INTAKE_HMAC_SECRET` and in the protected relay. Example JSON shape, synthetic data only:

```json
{"external_id":"provider-submission-001","first_name":"Demo","last_name":"Contact","email":"demo@example.invalid","phone":"555-010-1234","service_address":"123 Sample St, Durand, MI 48429","message":"Synthetic gutter inquiry","submitted_at":"2026-12-18T12:34:56-05:00"}
```

The relay computes HMAC-SHA256 using the exact raw UTF-8 body and timestamp as `timestamp + "." + rawBody`. Headers: `x-hq-timestamp` (10-digit current Unix seconds) and `x-hq-signature` (64 hex characters). The endpoint rejects stale, invalid or missing signatures and limits JSON size to 32 KiB. Retry the same external ID and same payload; it will not create another inquiry. Distinct submissions from the same person remain separate, suggested against normalized contacts. An altered payload for an existing provider ID is rejected by the database. A secure relay needs actual provider permissions and configuration; no relay subscription was installed.

## Optional direct Duda integration
Use only if the actual provider editor supports the documented Contact Form Webhook. Duda's documented widget integration uses a URL only and does not specify signing headers, so this alternative is less desirable than a signed relay. The native route is OFF by default. Generate a distinct 32-byte (or larger) random base64url token, at least 43 characters, store server-side as `HQ_DUDA_INTAKE_TOKEN`, and set `HQ_DUDA_FORM_TITLE` to the actual exact configured form title (public form appears to be Contact Us; confirm in editor). Separately set `HQ_DUDA_INTAKE_ENABLED=true` after an approved security review and test. The provider-facing capability URL is `https://<authorized-host>/api/inquiries/duda/<generated-token>`. Never publish this URL in page HTML, share it publicly, or expose it in source code. URL secrets can appear in infrastructure logs; use a secure relay when possible, restrict log access, rotate if exposed, and never configure this endpoint on an uncontrolled deployment.

The route accepts the documented Duda fields and verifies the expected form title; it computes a stable SHA-256 external ID from the normalized fields (including service address) and exact provider submission timestamp, since the documented widget body has no provider event ID. Identical callback retries are idempotent; repeated identical messages at the exact same provider timestamp cannot be distinguished. Do not enable both routes for the same form.

## Office workflow
Website inquiries appear in the dedicated HQ inbox. Exact normalized email/phone matches are review suggestions, **not** identity verification. The office user chooses the existing customer, or creates a customer explicitly only if no matching contact exists. Multiple matches require review. Public spam doesn't auto-create customers, jobs, appointments, invoices or communications. New, reviewed, linked and closed statuses are internal only. Keep existing notification email behavior unchanged.

Demo mode uses browser-only synthetic submissions; retry the same test submission to verify no duplicate. Never enter real leads into demo storage. Test files: `tests/website-inquiries.test.ts` and `tests/db-inquiries.mjs`. Live provider delivery, deployed database migration, integration credentials and retention/security policy remain unverified and need explicit approval.
