import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canViewIssuedDocument,presentCustomerDocument,exampleCustomerDocument,formatDocumentDate} from '../lib/customer-document.ts';
test('only issued documents are eligible for customer links',()=>{
 for(const status of ['sent','approved','declined','paid'])assert.equal(canViewIssuedDocument(status),true);
 for(const status of ['draft','void','unknown',null,undefined])assert.equal(canViewIssuedDocument(status),false);
});
test('presentation computes exact shared monetary totals and never forwards internal fields',()=>{
 const doc={kind:'invoice' as const,number:'INV-1',title:'Gutter work',amount:0,status:'sent' as const,notes:'internal note',contract_terms:'Customer terms',due_date:'2026-12-20',expiration_date:'2027-01-31'};
 const line={item_name:'Gutter installation',description:'Replace gutters',unit:'ft',quantity:40,unit_price:10,tax_rate:6,discount_type:'percent',discount_value:10,internal_cost:20};
 const p=presentCustomerDocument(doc,[line],100,'Example Customer','Example address');
 assert.equal(p.subtotal,400);assert.equal(p.discount,40);assert.equal(p.tax,21.6);assert.equal(p.total,381.6);assert.equal(p.balance,281.6);
 assert.equal(p.deadline,'2026-12-20');assert.equal(p.terms,'Customer terms');assert.equal(p.lines[0].amount,381.6);
 assert.equal('notes' in p,false);assert.equal('internal_cost' in p.lines[0],false);
});
test('demo provides accurate synthetic estimate and invoice figures, including deposit and payments',()=>{
 const estimate=exampleCustomerDocument('estimate');assert.equal(estimate.total,2100);assert.equal(estimate.deposit,0);assert.equal(estimate.deadline,'2027-01-17');
 const invoice=exampleCustomerDocument('invoice');assert.equal(invoice.total,2100);assert.equal(invoice.paid,500);assert.equal(invoice.balance,1600);assert.equal(formatDocumentDate(invoice.deadline),'January 17, 2027');
 assert.match(invoice.billTo,/Sample/);
});
test('optional footage is omitted from customer payload by default and totals never change',()=>{
 for(const kind of ['estimate','invoice'] as const){
  const hidden=exampleCustomerDocument(kind), detailed=exampleCustomerDocument(kind,true);
  assert.equal(hidden.showMeasurements,false);assert.equal(detailed.showMeasurements,true);
  assert.equal(hidden.total,detailed.total);assert.equal(hidden.balance,detailed.balance);
  assert.equal('quantity' in hidden.lines[0],false);assert.equal('unitPrice' in hidden.lines[0],false);assert.equal('unit' in hidden.lines[0],false);
  assert.equal(detailed.lines[0].quantity,100);assert.equal(detailed.lines[0].unit,'ft');assert.equal(detailed.lines[0].unitPrice,12);
 }
});
