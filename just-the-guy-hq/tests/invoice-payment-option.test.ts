import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewInvoicePaymentLink,squareSandboxCheckout,readInvoicePaymentOption,noOnlineInvoicePayment} from '../lib/invoice-payment-option.ts';
import {preparePreviewMime} from '../lib/preview-gmail.ts';
const origin='https://preview.example.com',sandbox='https://sandbox.square.link/u/Example1';
test('payment link is opt-in, invoice only, balance due only, and never live in preview',()=>{
 assert.equal(previewInvoicePaymentLink('invoice',50,noOnlineInvoicePayment,origin),undefined);
 assert.equal(previewInvoicePaymentLink('estimate',50,{enabled:true,sandboxLink:sandbox},origin),undefined);
 assert.equal(previewInvoicePaymentLink('invoice',0,{enabled:true,sandboxLink:sandbox},origin),undefined);
 assert.equal(previewInvoicePaymentLink('invoice',50,{enabled:true,sandboxLink:''},origin),origin+'/invoice-payment-preview');
 assert.equal(previewInvoicePaymentLink('invoice',50,{enabled:true,sandboxLink:sandbox},origin),sandbox);
 for(const link of ['https://square.link/u/Live','https://sandbox.square.link.evil.test/u/Bad','https://sandbox.square.link@evil.test/u/Bad','http://sandbox.square.link/u/Bad','https://sandbox.square.link/u/Test?redirect=x'])assert.equal(squareSandboxCheckout(link),null);
 assert.deepEqual(readInvoicePaymentOption('{"enabled":false,"sandboxLink":"fake"}'),noOnlineInvoicePayment);
});
test('invoice emails omit all signing actions and only include Square when enabled',async()=>{
 const data={doc:{kind:'invoice' as const,number:'INV-A',title:'Gutter repair',issue_date:'2026-12-18'},items:[{item_name:'Repair',description:'Repair',quantity:1,unit:'each',unit_price:50,tax_rate:0}],payments:[],client:{name:'Test Client'}};
 const body=async (on:boolean)=>{
  const mime=Buffer.from(await preparePreviewMime(data,'sample@example.com',[],undefined,{origin,option:{enabled:on,sandboxLink:sandbox}}),'base64url').toString();
  assert.doesNotMatch(mime,/Service-agreement/);
  const part=mime.match(/Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/);assert(part);return Buffer.from(part[1],'base64').toString();
 };
 const off=await body(false),on=await body(true);
 assert.match(off,/Billing notice only/);assert.doesNotMatch(off,/sandbox\.square\.link|Pay online with Square|Review &amp; Sign/);
 assert.match(on,/Pay online with Square \(Test\)/);assert.match(on,/sandbox\.square\.link\/u\/Example1/);assert.doesNotMatch(on,/Review &amp; Sign/);
});
