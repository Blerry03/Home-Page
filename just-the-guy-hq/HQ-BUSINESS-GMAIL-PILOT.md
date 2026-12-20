# Business Gmail pilot (private HQ preview)

The dedicated connection requests email identity and Gmail send only. Calendar and inbox permissions are not requested. The workspace owner authorizes once through Google; the preview encrypts the refresh token and stores it in a server-only table for that workspace. The test database and canonical preview hostname are explicitly pinned. No production deployment can start this flow.

1. Apply `supabase/upgrade-business-gmail.sql` to **Just The Guy HQ Test** only. Verify no browser roles can read or write the credentials table.
2. In Google Auth Platform, open the existing browser client and preserve its JavaScript origin. Add the following exact authorized redirect URI (not an origin):
   `https://home-page-git-hq-reliability-dec17-just-the-guy.vercel.app/api/business-gmail/callback`
3. In Vercel, use server-only variables scoped to **Preview → hq-reliability-dec17**. Confirm the service-role key belongs to the pinned test project. Set `HQ_GMAIL_BASE_URL` to the canonical preview origin (no path), `HQ_GMAIL_CLIENT_ID` and `HQ_GMAIL_CLIENT_SECRET` from the web client, and `GOOGLE_TOKEN_ENCRYPTION_KEY` to a stable strong secret. Never place secrets in Git, chat, or public variables. Finally set `HQ_BUSINESS_GMAIL_ENABLED=true` and redeploy that preview.
4. Sign in to HQ as the test owner and use **Connect business email** in the invoice editor. Select the business Gmail account and approve sending. Test an invoice created solely for QA and addressed to an authorized test recipient from a second signed-in device. Do not send a real customer invoice in this pilot.
5. Verify it was sent and recorded and does not request any signatures. Estimate signing remains disabled until a customer-only signing page, immutable agreement version, and end-to-end approval workflow are available. The private staff preview URL is not a customer link.

External Google OAuth apps in Testing using Gmail scope can require re-approval after seven days. See [Google's OAuth documentation](https://developers.google.com/identity/protocols/oauth2#expiration). Do not change publishing status for this pilot.
