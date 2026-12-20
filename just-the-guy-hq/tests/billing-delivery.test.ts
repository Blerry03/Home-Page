import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeBillingMime} from '../lib/billing-mime.ts';
import {validBillingEmail} from '../lib/billing-delivery.ts';
const input={sender:'business@example.com',recipient:'user@example.com',subject:'Invoice 101',text:'Hello',html:'<p>Hello</p>'};
test('email permits common addressing but rejects malformed headers',()=>{
 assert.equal(validBillingEmail('  blue+test@example.com  '),true);
 for(const bad of ['a@b','user@example.com,other@example.com','user@example.com\r\nBcc:test@example.com','<user@example.com>','a@b.'])assert.equal(validBillingEmail(bad),false);
});
test('PDF and only the selected photos become email attachments',()=>{
 const mime=Buffer.from(makeBillingMime({...input,attachments:[{filename:'Invoice-101.pdf',mimeType:'application/pdf',bytes:Buffer.from('%PDF-fixture')},{filename:'front.jpg',mimeType:'image/jpeg',bytes:Buffer.from([255,216,255,217])}]}),'base64url').toString();
 assert.match(mime,/To: <user@example.com>/);
 assert.match(mime,/multipart\/alternative/);
 assert.match(mime,/Content-Disposition: attachment; filename="Invoice-101.pdf"/);
 assert.match(mime,/Content-Disposition: attachment; filename="front.jpg"/);
 assert.equal((mime.match(/Content-Disposition: attachment/g)||[]).length,2);
});
test('MIME rejects unsupported files and attachment limit',()=>{
 assert.throws(()=>makeBillingMime({...input,attachments:[{filename:'a.svg',mimeType:'image/svg+xml',bytes:Buffer.from('demo')}]}),/Unsupported/);
 assert.throws(()=>makeBillingMime({...input,attachments:[{filename:'big.pdf',mimeType:'application/pdf',bytes:Buffer.alloc(21*1024*1024)}]}),/too large/);
});

test('plain estimate delivery requires explicit preview mode and excludes saved contract text',async()=>{
 const {canEmailEstimatePdf,estimatePdfDeliveryMode,estimatePdfDocument,estimatePdfNotice}=await import('../lib/estimate-pdf-delivery.ts');
 assert.equal(canEmailEstimatePdf(true,estimatePdfDeliveryMode),true);
 for(const mode of [undefined,'signed','invoice'])assert.equal(canEmailEstimatePdf(true,mode),false);
 assert.equal(canEmailEstimatePdf(false,estimatePdfDeliveryMode),false);
 const original={contract_terms:'Unapproved draft agreement',amount:100};
 const pdf=estimatePdfDocument(original);
 assert.equal(pdf.contract_terms,estimatePdfNotice);
 assert.equal(pdf.amount,100);
 assert.equal(original.contract_terms,'Unapproved draft agreement');
 const {renderBillingEmail}=await import('../lib/billing-email-template.ts');
 const email=renderBillingEmail({kind:'estimate',number:'TEST',title:'Synthetic estimate',customer:'Example',total:100,estimateNotice:estimatePdfNotice});
 for(const body of [email.text,email.html]){
  assert.ok(body.includes('does not request a signature or payment'));
  assert.doesNotMatch(body,/href="https:\/\//);
 }
});
