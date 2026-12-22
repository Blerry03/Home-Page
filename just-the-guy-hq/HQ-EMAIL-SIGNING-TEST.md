# Private email signing pilot

This pilot writes actual, versioned signature events and timestamps to the **test** database. It does not create a legally operative customer agreement, approve a production estimate, charge a customer, auto-send a message, or alter an invoice. The pilot intentionally cannot deliver to any customer.

## Preconditions

- The canonical HQ Vercel Preview uses the Just The Guy HQ Test database with upgrades v7, v8 and v9.
- The server database secret belongs to that test project and the Preview has the send-only Gmail configuration. Connect the shared business Gmail in HQ first.
- Set server-only `HQ_SIGNING_TEST_RECIPIENT` to the authorized private test address on this Preview branch only, then redeploy. There is no default.
- The tester already has authorized access to the protected Vercel Preview. No staff access bypass is included in the email. A signing link is not a Vercel share link; do not weaken or disable preview protection.

## End-to-end test

1. Create a fresh HQ draft estimate using fake customer, job, address and line items. Enter a current expiration date and a title beginning `TEST SIGNING - `. Use Blue's personal test address as the recipient. Test once without special-order materials and once with the checkbox and fake details.
2. In the HQ preview, open **Signatures**. Click **Check signing setup**, select the saved test draft and confirm the displayed test recipient. Click **Send signing test** once.
3. Open the email on the iPhone with authorized Vercel Preview access. The test link is valid for 24 hours. Review and separately sign each displayed section using the same name. Print or save the completed test record. Reopen the link and verify the saved timestamps persist.
4. Confirm the estimate remains draft, no invoices are signable, no pay link is added, and no email was sent to a customer. A newer test packet supersedes the older one for that estimate.

## Before any customer rollout

Keep the test path test-only. A separately reviewed rollout needs a customer-only reachable origin/entry path, stronger recipient verification appropriate for live contracting, approved agreement and notice versions, signed-copy retention, and end-to-end delivery and mobile verification. This pilot uses possession of an emailed link for its test receipt, not independent identity verification. Do not expose staff Preview access links to customers.
