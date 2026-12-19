# Real email in the isolated demo preview

The estimate and invoice editors have a separate **Send a real test email** control. It sends a real Gmail message from the verified business account to the manually entered recipient. Test PDFs are clearly marked, and estimates include a separate sample service-agreement PDF. Selected invoice photos are attached from the current demo property's local gallery. The test does not issue a document or enable payment or electronic signatures. Existing simulated Send actions are unchanged.

One-time setup (no API key, client secret, password or refresh token needed for preview):
1. In [Google Cloud Console](https://console.cloud.google.com/), select or create the business-owned HQ project, enable Gmail API, and set up Google Auth Platform branding/consent. Add the business Gmail address as a test user while in testing status.
2. Create a **Web application** OAuth client. Add the exact protected preview **origin** (HTTPS scheme and hostname, no path) under Authorized JavaScript origins. A stable protected preview branch hostname is preferable; individual deployment hostnames require adding each origin separately. This flow does not need a redirect URI.
3. Enter the public OAuth client ID in the test email panel. Alternatively configure NEXT_PUBLIC_HQ_TEST_GMAIL_CLIENT_ID for the intended isolated preview branch only.
4. Click Authorize business Gmail and choose the business account. Approve the Gmail send-only scope; identity is verified by Google's userinfo endpoint. Access tokens stay in browser memory and expire; no token is stored or transmitted to HQ.
5. Enter your own or expressly authorized test recipient, review the document, and click Send real test email. Confirm the exact recipient. Gmail must return a message ID before the app reports sending. Check Sent mail before retrying an uncertain delivery.

Do not enter customer data into the demo or rely on test PDFs for legal signing/payment. This browser-only flow is intentionally separate from the live authenticated server route. Production estimate sending remains gated on verified legally reviewed live signing; production invoice sending still needs the server Google/Supabase setup documented in GOOGLE-CALENDAR-SETUP.md.

Official Google references:
- https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid
- https://developers.google.com/identity/oauth2/web/guides/use-token-model
- https://developers.google.com/workspace/gmail/api/guides/sending
