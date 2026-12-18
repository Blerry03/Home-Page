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
