# Shared HQ pilot (not configured in the current browser-only preview)

Use one private Supabase organization with separate accounts for Blue, Sara, and Josh, not a shared password. The protected preview branch currently has no database connection. The separate test project has owner/admin row-level security and an activity log, but newer modules need their staged migrations before an isolated pilot.

Core Customers, Contacts, Properties, Jobs (including schedule), and Estimate/Invoice records are database-backed in connected mode. The foreground workspace checks the existing activity log about every 15 seconds, on return to the tab and reconnect, and periodically reloads the list to catch missed events. It defers auto-refresh while an editor is open and verifies original scalar values before updating a standard modal record to prevent silently overwriting teammate edits. It does not claim conflict resolution for every billing or field workflow. The preview remains labeled demo and is not silently uploaded.

Other features:
- Job checklists, property/job photos, message records and inquiry records have staged database paths that still need hosted test configuration. Real SMS, customer signing/notifications, payments, and website webhook stay disabled. Browser-only demo receipts, stars/read markers, Square test settings, and unsaved drafts are not shared.
- Review who needs access to financial, payroll, or customer records before granting broad administrator access. Use individual memberships and confirm cross-workspace denial and revocation. Do not add memberships automatically or invite unverified addresses.
- First use a separate, verified test environment and synthetic records. Do not move real demo-browser data, attach a production database, enable sending, or publish by default. Verify migrations and RLS, then attach only to the isolated preview. Test two devices/accounts: edit a test customer's fields and move a scheduled job on one; confirm on the other, including stale-edit handling. Then test billing and files separately before business use.

Local checks: `npm test`, `node tests/db-workspace-sync.mjs`. The latter uses three synthetic account identities in a local database and verifies that a fourth identity cannot access the workspace.
