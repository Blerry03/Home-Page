import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderBillingEmail} from '../lib/billing-email-template.ts';
import {makeBillingMime} from '../lib/billing-mime.ts';
const fixture={kind:'estimate' as const,number:'DEMO-1',title:'Gutter guard installation',customer:'Sample <name>',total:650,deadline:'January 31, 2027',hasLogo:true};
test('branded customer email escapes markup, presents total, includes only verified HTTPS view URL',()=>{
 const email=renderBillingEmail({...fixture,viewUrl:'https://example.com/customer-document?id=sample&share=test'});
 assert.match(email.html,/View Estimate/);assert.match(email.html,/\$650\.00/);assert.match(email.html,/cid:jtg-brand-logo/);assert.match(email.html,/Sample &lt;name&gt;/);assert.match(email.html,/share=test/);
 const bad=renderBillingEmail({...fixture,viewUrl:'javascript:alert(1)'});assert.doesNotMatch(bad.html,/javascript:|>View Estimate</);assert.match(bad.html,/Open the attached PDF/);
});
test('invoice hero shows actual balance, optional selected photo count and PDF',()=>{
 const email=renderBillingEmail({...fixture,kind:'invoice',paid:150,photoCount:2});
 assert.match(email.html,/\$500\.00/);assert.match(email.html,/2 attached/);assert.match(email.text,/Payments received: \$150\.00/);
 const mime=Buffer.from(makeBillingMime({sender:'business@example.com',recipient:'customer@example.com',...email,inlineLogo:Buffer.from([1,2,3]),attachments:[{filename:'Invoice-1.pdf',mimeType:'application/pdf',bytes:Buffer.from('%PDF-fixture')}]}),'base64url').toString();
 assert.match(mime,/multipart\/related/);assert.match(mime,/Content-ID: <jtg-brand-logo>/);assert.match(mime,/Content-Disposition: inline/);assert.equal((mime.match(/Content-Disposition: attachment/g)||[]).length,1);
});
