export const testTitlePrefix='TEST SIGNING - ';
export const testContract='TEST ONLY. This sample service agreement is for a Just The Guy HQ signing test. No work is authorized, no payment is due, and this test does not create a customer agreement.';
export function signingTestEligible(doc:{kind?:unknown;status?:unknown;title?:unknown;archived_at?:unknown;recipient_email?:unknown},testRecipient:string){
 return Boolean(testRecipient)&&doc.kind==='estimate'&&doc.status==='draft'&&!doc.archived_at&&
  typeof doc.title==='string'&&doc.title.startsWith(testTitlePrefix)&&
  typeof doc.recipient_email==='string'&&doc.recipient_email.trim().toLowerCase()===testRecipient;
}
