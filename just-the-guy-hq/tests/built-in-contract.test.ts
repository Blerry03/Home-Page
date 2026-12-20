import assert from 'node:assert/strict';
import test from 'node:test';
import {defaultContract,prepareDemoSigningPacket,demoSigningPacketsKey,contractDraftKey,BUILT_IN_CONTRACT_REVISION} from '../lib/built-in-contract.ts';
import {exampleCustomerDocument} from '../lib/customer-document.ts';
import {noSpecialOrder} from '../lib/special-order.ts';
const example=exampleCustomerDocument('estimate');
const identity={id:'example-estimate',number:example.number,title:example.title};
function memory(){const records=new Map<string,string>();return {getItem:(key:string)=>records.get(key)||null,setItem:(key:string,value:string)=>{records.set(key,value);}}}
test('built in contract binds the estimate and remains an attorney-review preview',()=>{
 const text=defaultContract(example);
 assert.match(text,/DEMONSTRATION ONLY/);assert.match(text,/NOT FOR CUSTOMER USE/);
 assert.ok(text.includes(example.number)&&text.includes(example.billTo)&&text.includes(example.address)&&text.includes('$2,100.00'));
 assert.match(text,/written change order/);assert.match(text,/statutory right to cancel/);assert.match(text,/avoid double recovery/);
 assert.match(text,/both parties must sign a written change order/);
 assert.match(text,/separate, optional written permission/);
 assert.match(text,/Optional attachment: Special-order material acknowledgment/);
 assert.match(text,/Required transaction notices/);
 assert.match(text,/Michigan license type, license holder, and number/);
 assert.doesNotMatch(text,/\{\{(?:CUSTOMER|ADDRESS|ESTIMATE|PRICE)\}\}/);
});
test('same demo packet is idempotent; a revised estimate preserves the earlier packet',()=>{
 const storage=memory();
 const one=prepareDemoSigningPacket(storage,identity,example,noSpecialOrder);
 assert.equal(prepareDemoSigningPacket(storage,identity,example,noSpecialOrder),one);
 const previous=JSON.parse(storage.getItem(demoSigningPacketsKey)!)[0];
 assert.equal(previous.contractRevision,BUILT_IN_CONTRACT_REVISION);
 const two=prepareDemoSigningPacket(storage,identity,{...example,total:2200},noSpecialOrder);
 assert.notEqual(two,one);
 const rows=JSON.parse(storage.getItem(demoSigningPacketsKey)!);
 assert.deepEqual(rows[0],previous);assert.equal(rows[1].version,2);assert.match(rows[1].contractText,/\$2,200.00/);
});
test('legacy saved custom contract survives; special order changes create a distinct packet',()=>{
 const storage=memory();
 storage.setItem(contractDraftKey('demo',identity.id),'Existing sample override');
 const one=prepareDemoSigningPacket(storage,identity,example,noSpecialOrder);
 assert.equal(JSON.parse(storage.getItem(demoSigningPacketsKey)!)[0].contractText,'Existing sample override');
 assert.notEqual(prepareDemoSigningPacket(storage,identity,example,{enabled:true,details:'Rare blue coil',maximumAmount:600}),one);
 assert.equal(JSON.parse(storage.getItem(demoSigningPacketsKey)!)[1].specialOrder.maximumAmount,600);
 assert.throws(()=>prepareDemoSigningPacket(storage,identity,example,{enabled:true,details:'',maximumAmount:null}),/Describe/);
});
test('invoices and mismatched estimate identity are rejected',()=>{
 const storage=memory();
 assert.throws(()=>prepareDemoSigningPacket(storage,identity,exampleCustomerDocument('invoice'),noSpecialOrder));
 assert.throws(()=>prepareDemoSigningPacket(storage,{...identity,number:'other'},example,noSpecialOrder));
 assert.equal(storage.getItem(demoSigningPacketsKey),null);
});

test('a historical agreement is not silently rewritten on the first new-template preview',()=>{
 const storage=memory();
 const old={id:'earlier',estimateId:identity.id,number:identity.number,title:identity.title,scopeSnapshot:example,contractText:'Earlier demonstration agreement',version:1,createdAt:'2026-12-18T00:00:00Z',contractRevision:'JTG-SERVICE-PREVIEW-1'};
 storage.setItem(demoSigningPacketsKey,JSON.stringify([old]));
 prepareDemoSigningPacket(storage,identity,example,noSpecialOrder);
 const [original,newPacket]=JSON.parse(storage.getItem(demoSigningPacketsKey)!);
 assert.deepEqual(original,old);
 assert.equal(newPacket.contractRevision,BUILT_IN_CONTRACT_REVISION);
 assert.equal(newPacket.version,2);
});
