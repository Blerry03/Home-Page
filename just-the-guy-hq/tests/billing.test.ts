import {test} from 'node:test';
import assert from 'node:assert/strict';
import {billingDocumentTotal,billingLineTotals,validateBillingDates} from '../lib/billing-money.ts';
test('edited draft totals preserve cents across multiple items and discounts',()=>{
 const lines=[{quantity:50,unit_price:12,tax_rate:0},{quantity:2,unit_price:25.15,tax_rate:6,discount_type:'percent',discount_value:10}];
 assert.equal(billingDocumentTotal(lines),647.99);
 assert.equal(billingDocumentTotal([]),0);
 assert.equal(billingLineTotals({quantity:3,unit_price:.1,tax_rate:0}).total,.3);
});
test('date changes reject missing issue dates and due dates before issue',()=>{
 assert(validateBillingDates('','2026-12-22'));
 assert(validateBillingDates('2026-12-22','2026-12-21'));
 assert.equal(validateBillingDates('2026-12-22','2026-12-22'),'');
 assert.equal(validateBillingDates('2026-12-22',''),'');
});
