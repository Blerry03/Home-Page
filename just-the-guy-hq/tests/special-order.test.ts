import {test} from 'node:test';
import assert from 'node:assert/strict';
import {noSpecialOrder,normalizedSpecialOrder,specialOrderError,specialOrderFromDocument,specialOrderNotice} from '../lib/special-order.ts';
test('ordinary estimate has no special-order disclosure',()=>{
 assert.deepEqual(normalizedSpecialOrder({enabled:false,details:'Old text',maximumAmount:600}),noSpecialOrder);
 assert.equal(specialOrderError(noSpecialOrder),'');
});
test('checked estimate requires material description, optional finite maximum',()=>{
 assert.match(specialOrderError({enabled:true,details:'   ',maximumAmount:600}),/Describe/);
 assert.equal(specialOrderError({enabled:true,details:'Custom olive green 6-inch coil',maximumAmount:null}),'');
 assert.ok(specialOrderError({enabled:true,details:'Color',maximumAmount:-1}));
 assert.ok(specialOrderError({enabled:true,details:'Color',maximumAmount:6.123}));
 assert.deepEqual(specialOrderFromDocument({special_order:true,special_order_details:' Copper penny ',special_order_max_amount:600}),{enabled:true,details:'Copper penny',maximumAmount:600});
 assert.match(specialOrderNotice,/does not waive cancellation or refund rights/);
});
