import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoStore} from '../lib/data.ts';
import {filterCustomers,initialProperty,initialPropertyError} from '../lib/crm-intake.ts';

const store=demoStore();
test('search accepts partial and mixed-case customer name, property, contact, phone and email',()=>{
 for(const query of ['exAmple hOa','5550100131','123 example street','alex morgan','approvals@example.com','building b','Example HOA owosso']){
  assert.deepEqual(filterCustomers(store,query).map(c=>c.id),['c1'],query);
 }
 assert.deepEqual(filterCustomers(store,'test unknown'),[]);
 assert.deepEqual(filterCustomers(store,''),[]);
});
test('omitting property does not create an empty record; partial input is rejected',()=>{
 assert.equal(initialProperty({name:'Test'}),null);
 assert.equal(initialPropertyError({name:'Test'}),null);
 assert.match(initialPropertyError({first_property_street:'123 Test Ave'})||'',/street address and city/);
 assert.match(initialPropertyError({first_property_zip:'48867'})||'',/street address and city/);
});
test('valid property is normalized and defaults are safe',()=>{
 const form={first_property_street:' 123 Test Ave ',first_property_city:' Owosso ',first_property_state:' mi ',first_property_zip:' 48867 '};
 assert.equal(initialPropertyError(form),null);
 assert.deepEqual(initialProperty(form),{label:'Main property',address_line1:'123 Test Ave',city:'Owosso',state:'MI',postal_code:'48867',notes:null});
});
