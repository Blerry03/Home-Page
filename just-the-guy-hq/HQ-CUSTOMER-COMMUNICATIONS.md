# Website inquiries and customer conversations
## Private preview
- Open **Inquiries** in the desktop sidebar or **Tools → Website inquiries** on a phone. Use only the sample form and fictional data.
- Open **Messages** from the sidebar, phone tabs, or a customer's record. Use demo messages to test how staff see the same thread. Internal notes are separate from customer replies. Select **New conversation**, search by customer name or phone, then choose a recipient or add a new customer. Selecting a customer reopens their existing thread without duplicating it; the first explicitly saved message or note starts their history. No message is sent merely by opening a conversation.
- The preview is not the public website. It does not send real SMS, email, or portal messages. Routine calendar updates remain internal.
## Before enabling inquiry intake
1. Confirm the specific public forms and access to their editor. On the current business contact page the fields are first name, last name, email, phone and message. Confirm the form title and exact field labels in the editor, and keep the existing owner notification active as a fallback.
2. In a separate test workspace, apply the staged database updates in order; verify the organization and staff permissions. Use a test-only relay with a server-side secret, never one embedded in the browser. Test delivery, duplicate retries, invalid contact fields and failure handling using fictional contacts.
3. After approval, connect the public form's webhook or an approved server-side relay. Send one clearly identified test inquiry with permission, confirm exactly one HQ lead and that the existing notification still arrives. Have a rollback plan that removes only the new webhook and leaves the original form working.
4. New submissions are requests, not booked work. Review existing-contact matches before linking and never treat a contact-form phone number as permission for marketing texts.
## Before enabling real customer messaging
1. Decide whether to use the current advertised business number or a dedicated number. Verify messaging eligibility and the carrier's voice-routing and existing-text impact before any switch or number port.
2. Choose an authorized two-way provider and complete any required US carrier registration and consent/opt-out setup. Restrict the shared inbox to staff with a genuine need for customer communications. Never expose internal notes in customer channels.
3. Test inbound replies, manual outbound sends, status callbacks, retry/idempotency, opt-outs and cross-workspace access in a provider sandbox. No recurring customer or schedule notices. Turn on real sending only after approval and confirm both directions against a designated test contact.

## Usability shortcuts
- Use the search bar or Ctrl/Cmd+K to switch directly to a customer, property, work order, invoice or estimate. Search for an action, or focus an empty search to find shortcuts.
- The dashboard Action center uses actual stored dates and statuses to surface overdue work, unscheduled approved work, unbilled completion, draft documents and dates needing review. These are internal review prompts, not automatic messages, accounting decisions or payment requests.

## Document delivery and built-in service agreement
- The large blue Send Estimate/Send Invoice button is the final control after the form and preview. Save draft remains a separate, secondary action.
- An explicit simulated estimate send prepares the existing estimate scope snapshot and built-in service contract together; special orders add their distinct acknowledgment. It reuses identical unsigned demo versions and never alters previous snapshots. New and saved estimates use the same agreement logic. No email is sent in demo.
- The built-in agreement is an attorney-review preview, not approved legal terms. Live estimate sending is deliberately blocked until the legally reviewed template and verified signature/consent workflow are enabled. Invoice sending remains subject to the existing business Gmail requirements.

## Staged Twilio texting pilot (feature off)
Apply the v11 inbox and v13 SMS migrations to an isolated database after verifying permissions. In this branch, the preview still uses simulated messages and cannot text. Set these server-only variables on the separately approved, connected deployment:
- `HQ_SMS_ENABLED=true`, `HQ_SMS_ORG_ID`, `HQ_TWILIO_ACCOUNT_SID`, `HQ_TWILIO_AUTH_TOKEN`, and `HQ_SMS_FROM` (one SMS-enabled sender). Do not expose credentials to a browser, repo, or chat.
- `HQ_SMS_WEBHOOK_URL`: exact HTTPS URL ending in `/api/messages/inbound`; register that URL as the sender's POST inbound webhook. Use Twilio SDK request verification and configure provider opt-out handling. Do not remove Vercel preview protection to expose a webhook; use an approved endpoint after the pilot design is reviewed.
- `HQ_SMS_TEST_RECIPIENTS`: comma-separated approved US test numbers. Leave `HQ_SMS_LIVE_RECIPIENTS` off during testing. Enable broader sending only after provisioning, authorized registration and consent checks, and approval. No marketing, automatic messages, port, number purchase, or voice routing changes are part of this patch.

Send is a deliberate staff action, verifies the workspace and exact saved primary phone, and requires staff to confirm prior texting permission. Keep the corresponding consent record. The request attempt is reserved once before provider contact; uncertain requests are not replayed automatically. Responses distinguish provider acceptance from actual delivery. Inbound SMS text is added only when the signed callback matches one unambiguous customer; unknown or ambiguous numbers and attachments are not assigned to a thread; check the provider console for them. STOP is recorded by number even for unknown senders and blocks new sends; use provider-managed opt-out responses. Delivery status callbacks, a shared unmatched inbox, and resubscription workflows are not enabled. No messages or porting were performed in the tests.
