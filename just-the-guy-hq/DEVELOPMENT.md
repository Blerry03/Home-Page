# HQ development backlog

All changes target `hq-upgrades-test` and Just The Guy HQ Test. Production and customer communications require separate authorization.

| Priority | Work | Status |
| --- | --- | --- |
| 1 | Organization access and audit trail | Test policies, privilege grants, and audit triggers installed. Shared workspace owner verified. Individual accounts require a separate provisioning decision. |
| 1 | Reliability | Add activity views, safe synchronization, stale-write protection, recoverable deletes, duplicate prevention, restore verification, and monitoring. |
| 2 | Customer intake and calendar | Customer lookup now includes contact details and service addresses. Next, create the customer, property, and appointment in one transaction from the calendar. Add appointment times, crew assignments, dispatch, and conflict checks. |
| 2 | Dashboard and CRM | Add global search, linked timelines, reminders, configurable widgets, lead tracking, and mobile quick actions. |
| 3 | Estimate to payment | Extend gutter pricing presets, branded PDFs, approvals, conversion to jobs and invoices, portal, balances, and reconciliation. Configure email, SMS, and Square only with authorized test credentials. |
| 4 | Field operations | Expand measurements, preparation lists, inventory, suppliers, checklists, photos and file storage, employee hours, subcontractors, and job costing. |
| 5 | Bookkeeping and reporting | Add duplicate-safe transaction imports, merchant rules, receipt matching, accountant exports, and reports from actual records. |
| 5 | Marketing and automation | Add authorized lead sources, deduplicated follow-ups, and an automation log. |
| Throughout | Product design | Apply the company color palette, responsive layouts, accessible controls, and user preferences while preserving existing features. |

Reference workflows include [Housecall Pro scheduling](https://help.housecallpro.com/en/articles/6758788-scheduling-jobs-and-estimates), [Jobber quote approvals](https://help.getjobber.com/en/articles/quote-approvals/), [ServiceTitan dispatch](https://help.servicetitan.com/v1/docs/dispatch-pro-overview), and [CompanyCam project links](https://help.companycam.com/en/articles/8653668-using-the-companycam-quickbooks-online-integration). For HQ, the common thread is linking work to the customer and service property from intake through payment.

Before closing an item, record its Preview build, database permission tests where relevant, and functional checks. Review desktop and mobile behavior before calling a user-facing module complete.

## Estimate and invoice foundation pass (2026-11-23)

Implemented on `hq-upgrades-test` against the isolated Just The Guy HQ Test project:

- Database-backed, atomic estimate/invoice number allocation with configurable prefix, year, and padding; legacy matching numbers are included when the sequence starts. The sequence allocator lives in the non-public `private` schema and validates workspace ownership/admin access.
- Draft creation now snapshots catalog costs and selected measurement runs, validates customer/property/job/contact relationships, and saves line items and document totals in one RPC transaction.
- Database triggers recalculate draft totals from line items and prevent deletion or silent financial edits after a document is issued.
- New-document editor can load active catalog services and job measurements; choose a matching gutter preset to populate footage and preserve a measurement snapshot.
- Estimate/invoice lists support customer/address/number/title search plus status and date filters. Issued documents are read-only from the billing editor; payments are limited to invoices and cannot exceed the remaining balance.
- Drafts with an empty document number receive a number at save time. The demo flow uses the same readable format.

Verification: `npm run build` passes. Rollback-only test-database checks confirmed automatic estimate numbering, a $1,624.50 two-line subtotal/discount/tax calculation, live draft total recalculation, and rejection of issued-document edits; no dummy rows were retained. The service and measurement loaders still depend on the target database migration. Direct email delivery, customer approval portal/signatures, Square payment collection, job conversion, reminder automation, and full billing settings screens remain unimplemented. No customer emails or real payments are sent or collected by this pass.

## Dispatch and reliability pass (2026-12-17)

Isolated branch based on the latest dashboard aesthetic work, not production.
- Universal search covers customer/contact details, property address, jobs and billing document numbers.
- Open-job filters, timed appointment sorting and advisory conflict warnings; overlaps are not automatically blocked because multiple crews may work at once.
- Mobile dashboard puts the actual daily field list first, with start/complete controls; completed status is persisted in demo and uses a conditional scoped update in connected mode.
- Frontend prevents deletion of linked CRM/billing records. Database-level enforcement of all CRM relationships and recoverable archival is still a later task.
- Paginated organization-scoped reads, stale refresh protection, explicit record mutation scoping, and verification of actual deletion results.
- Billing compose validates dates and measurement sizes, locks concurrent submissions within the editor, clears local drafts after durable save, and asks the operator to verify the recipient before sending or retrying. These safeguards do not yet provide a server-side email delivery ledger or guarantee idempotent sends.
- Pinned resolved dependencies in the lockfile and added dispatch regression tests.

Test in demo mode only. No Supabase migration, production write, external email/calendar operation, or payment was performed. The authenticated test workspace, real Gmail delivery, Calendar integration, payment processing and full business workflow remain to be verified separately.

## Master requirements tracking (December 17–18)

This is the staged implementation branch `hq-reliability-dec17`. Use the isolated demo or an explicitly verified test environment; do not promote this branch to production merely because it builds.

| Area | Implemented or improved in demo | Remaining before production |
|---|---|---|
| Dashboard & CRM | Shared customers/properties, history, matching by name/phone/email, global search, desktop and mobile operational views | Full duplicate merge audit, roles, configurable widgets, tasks and activity timeline |
| Scheduling | Day/week/month navigation, new customer/property/appointment together, conflict warning, job statuses and mobile work list | Named crews, drag/drop, recurrence, availability, two-way Google testing; internal scheduling must never automatically email customers |
| Estimates and invoices | Manual recipient, itemized amounts, draft persistence, numbering, preview; later edits refresh document totals and details; direct send code gated to connected mode | Test server PDF/email/approval and deduplicated conversion; immutable revision and delivery ledger; customer acceptance and signatures |
| Payments | Demo received-payment history, partial balance, duplicate-reference guard, full-paid state; payment records cannot be casually deleted | Atomic server-side balance validation, idempotency, audited reversals, actual Square/provider testing and verified reconciliation |
| Jobs & field | Customer, job and property links; status and existing measurement tools | Photos and storage security, material reservations, work order and job costing, signatures and actual crew permissions |
| Finance, inventory & personnel | Existing separate screens and basic tools | Shared real data, payroll approvals, secure bank feeds, receipt matching and reconciliation, tax export, real profit reporting |
| Leads, marketing, communication | Explicit operator-initiated document send code; existing lead-source fields | Pipeline, approved message templates, communication logs, authorized provider connections, marketing analytics |
| Brand and culture | Official logo, authentic crew image, blue/green branding, responsive work views | Admin-managed logo/photo/slogans and milestones, personalized dashboard, role-specific navigation and accessibility review |
| Reliability & security | Scoped reads/writes, linked-record guards, safer billing actions, local tests | Role-separated accounts, RLS and storage verification, audited backups and restore, true multi-user concurrency and monitoring |

No production migration, email, calendar event, payment charge, or real customer record change was performed in this pass.

Job-to-billing continuation: existing job details show linked estimates and invoices, allow opening those documents directly, or prepare a new draft with the saved customer, property, job title and appropriate contact. Draft autosave is scoped to the specific job so a different job does not inherit it. This is a deliberate draft-preparation action, not automatic invoicing; no external message or payment occurs. Verified job relation persisted after reload and newly created document reopened directly from the work order.

### Approved estimate → draft invoice

`upgrade-billing-conversion-v2.sql` is **staged**, not applied to the hosted database. It adds an immutable linked source, tenant-scoped foreign key, one-invoice-per-estimate unique index, explicit approved-status validation, duplicate legacy invoice detection, and a transactional conversion RPC. Repeated conversion reopens the same invoice. The billing contact, source job/property, catalog cost and measurement snapshots, pricing, tax and terms are copied into the draft; no customer message or charge occurs. Until the upgrade is applied to the verified test database, connected conversion reports that the protected upgrade is unavailable rather than falling back to unsafe duplicate creation. Demo conversion is functional and tested. Corrected saved estimate expiration vs invoice due dates and included the approved company logo in print/PDF headers.

Run `npm run test:db` for an isolated embedded PostgreSQL regression: applies prior migrations and this upgrade, tests approval, recipient and line-item totals, idempotent retries, source immutability and cross-tenant denial. It uses synthetic auth fixtures and never touches an external DB. Actual multi-session/PostgREST and Supabase role testing remain required prior to deployment.

### Approved estimate → work order

`upgrade-job-conversion-v3.sql` is staged for the isolated test workspace after billing conversion v2. It adds the tenant-scoped estimate-to-job relationship, duplicate prevention, immutable original customer/property association, and an atomic conversion RPC. If the estimate already has a job, reopen it; otherwise create one approved and unscheduled work order. The job record shows its source estimate and any converted invoice, even if the invoice was prepared before scheduling. No automatic appointment or customer email. Demo verified two conversion attempts return one job, job can be scheduled manually, source linkage survives reload, and associated estimates remain accessible. Embedded database tests also confirm unauthorized conversion, unapproved rejection, immutable links and safe deletion rules.

### Internal work-order checklists and desktop usability

Added persistent job-specific checklists with standard gutter-work template (explicitly added by an operator), custom tasks, completion progress and corrections. The job view keeps checklist and billing history together; all actions are internal. Staged `upgrade-job-checklists-v4.sql` creates protected tenant-linked storage, normalized duplicate protection, completion actor/time and audit logging; no production or hosted test database migration was run. Local browser checks cover adding the template, custom task, completing/reopening, removing an incomplete task, persisted reload, and small-screen layout. Embedded PostgreSQL verifies normalized duplicate rejection, completion metadata, deletion protection and cross-organization access. Fixed global search overlapping job dialogs. Compact desktop dashboard preserves the full visible December month on a 1365×900 work laptop (calendar bottom 844 pixels) without changing the phone-first daily list. Three actual demo screenshots were visually checked.

### Private job photo and PDF gallery

A saved work order now has an expandable gallery with before, during, after, and document categories, optional captions, thumbnails, file downloads, and a retained archive history. Preview mode uses browser IndexedDB for synthetic files; it is not cloud storage. JPEG, PNG, WebP and PDFs (documents only) up to 10 MB are supported. No automatic sharing or marketing publication. The staged v5 migration creates a private bucket and job-linked metadata with tenant relationships, owner/admin access, upload reservation, object existence check, and immutable file identity. Authenticated storage downloads use transient local blob URLs, not public or shareable URLs. Failed uploads retain a visible incomplete record; archived bytes are retained for administrator-controlled recovery/retention. The isolated PostgreSQL test uses a mock Storage schema to verify metadata/object RLS and guard logic. Actual Supabase Storage API, policies, recovery, field roles, backup, HEIC conversion and larger uploads require verified test-project validation before production use.

### Preview feedback: customer intake, email and property photos

- New job forms search for existing customers by name, phone, contact email or saved address. Customer creation can include a first address, and customer records can retain multiple separately added properties.
- The new and saved estimate/invoice editors identify required fields with red stars and mark optional inputs. Drafts can be saved without a recipient; sending needs a valid recipient, issue date and line item. The sender confirms the recipient explicitly. Demo "Test send" uses only an isolated local history and never contacts Gmail or updates the document to Sent.
- Connected sending renders the branded PDF within the server route instead of fetching the deployment through Vercel's preview sign-in wall. The server checks the authenticated owner, organization, business Gmail identity and expected recipient, and verifies Gmail's acceptance before updating the draft status. No public document links are added to new emails. Gmail OAuth still needs verified credentials and consent on the intended deployment; no live customer delivery was tested.
- Upload property photos once and choose explicitly which ones to include on an invoice. No selection is carried automatically to another invoice. Private storage is staged in v6, not applied remotely. Only ready photos from that invoice's saved customer/property are eligible, and the attachment count and size caps are checked. The property gallery keeps the images for future use without sending or publishing them automatically.
- Tests use fake workspace data and embedded PostgreSQL. The Next send route was exercised with a local mock of Google and Supabase, checking that the PDF and selected photos (and no other photos) were in the email and that stale recipient and unavailable photo requests were rejected.

### Customer document and email visual redesign

The updated customer's estimate and invoice appearance uses a navy company header, official logo, large total/balance, clear item descriptions and right-aligned prices, dates, terms, and green accents. Email is an inline-brand MIME message with the PDF attached, optional selected photos, and an accessible mobile-friendly layout. A View Estimate/Invoice button appears in actual outgoing email only when a verified public customer-document deployment is explicitly configured via CUSTOMER_DOCUMENT_BASE_URL (not the protected preview). The private synthetic viewer supports visual review without exposing records or making a real commitment. No public deployment, real email, payment or acceptance was performed. The sample email design can be viewed at /email-preview?demo=estimate or ?demo=invoice in the protected test deployment. Real external access and approval/payment workflows must be tested separately.

### Separate scope and service-contract signing

The estimate editor has its own scope acceptance terms and independent service-contract draft and version preparation. The preview can open the exact saved sample estimate and contract in a phone-friendly two-step signature demo. Each step displays what is being accepted and requires independent electronic-record and signature consent and a typed name. Demo completion is not a contract or live signature: it provides an illustrative record only. The staged v7 SQL stores protected immutable scope and contract snapshots, version/hash binding, typed signer and verified-email reference, independent consent/time events, and append-only evidence; prevents duplicate and out-of-order signatures and stale or cross-tenant packets. No ordinary admin can create signature events. An approved, identity-verifying server flow (email proof or trusted signing provider), consent/disclosure review, customer copies/countersign, tested real storage/email delivery and attorney-approved contract text are prerequisites to enabling live acceptance. Do not route actual clients to this protected preview. Legal requirements may vary with contract and method of sale; see Michigan UETA, E-SIGN, and LARA guidance linked in the agreement editor. v7 is staged only; never applied to production.

### Optional special-order material acknowledgment

Both new and saved draft estimates have an optional special-order/nonreturnable materials checkbox, customer-facing description and optional disclosed maximum cancellation amount (not internal cost or an automatic charge). A normal estimate retains the ordinary two-step scope/contract signing flow. A marked estimate prepares a distinct acknowledgment between the scope and service contract; the separate signature and exact description are included in the demo record and version history. The preview explicitly discloses documented, reasonably nonrecoverable costs after applicable cancellation rights, including credits for returns/reuse/resale/salvage; nothing waives those rights. v8 staged migration adds atomic flagged-estimate draft intake, immutable special-order snapshot/hash and distinct ordered signing event; ordinary estimates remain unchanged. Real special-order email is deliberately blocked until the identity-verified signing workflow can deliver and record the required acknowledgment. No real charge, email, signature, migration or production publication. Have the final language reviewed by Michigan counsel before enabling it, alongside required statutory cancellation notices and actual customer copy delivery.

### Optional customer-facing footage and unit pricing (v9, staged)
New estimates and invoices default to price-only service lines. The staff checkbox controls the customer print preview, PDF email attachment, web viewer and newly prepared agreement snapshot; quantities and rates remain in the internal record. Free-text details/terms are unchanged. Saved draft settings are editable, issued records are locked, and invoice conversion retains the estimate's preference. v9 preserves the disclosure of existing documents and previously prepared signing packets, adds atomic draft persistence and excludes structured unit detail from new hidden-footage signing snapshots while binding the original scope hash. Apply v9 after v8 in a verified test database before configuring real sends. No production deployment or hosted database updates.
