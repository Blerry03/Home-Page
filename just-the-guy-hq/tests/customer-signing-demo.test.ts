import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoSignatureReady,demoSigningReducer,initialDemoSigningState,readDemoSigningPacket,restoreDemoSigningReceipt} from '../lib/customer-signing-demo.ts';
import {exampleCustomerDocument} from '../lib/customer-document.ts';
const attempt={type:'sign' as const,name:'Sample Customer',sampleName:'Sample Customer',recordsConsent:true,signatureConsent:true,documentNumber:'DEMO-001',signedAt:'2026-12-18T22:00:00.000Z'};
test('electronic-record consent, typed sample name, and explicit signing intent are each required',()=>{
 assert.equal(demoSignatureReady('Sample Customer','Sample Customer',true,true),true);
 assert.equal(demoSignatureReady('Wrong Name','Sample Customer',true,true),false);
 assert.equal(demoSignatureReady('Sample Customer','Sample Customer',false,true),false);
 assert.equal(demoSignatureReady('Sample Customer','Sample Customer',true,false),false);
 assert.equal(demoSigningReducer(initialDemoSigningState,attempt),initialDemoSigningState);
 const start=demoSigningReducer(initialDemoSigningState,{type:'start'});
 assert.equal(demoSigningReducer(start,{...attempt,recordsConsent:false}),start);
 assert.equal(demoSigningReducer(start,{...attempt,signatureConsent:false}),start);
});
test('scope and contract signing are sequential, separately recorded and not interchangeable',()=>{
 const start=demoSigningReducer(initialDemoSigningState,{type:'start'});
 const estimate=demoSigningReducer(start,attempt);
 assert.equal(estimate.phase,'contract-signing');assert.equal(estimate.estimate?.kind,'estimate');assert.equal(estimate.contract,null);
 assert.equal(demoSigningReducer(estimate,{...attempt,signatureConsent:false}),estimate);
 const contract=demoSigningReducer(estimate,{...attempt,documentNumber:'CONTRACT-DEMO-001',signedAt:'2026-12-18T22:02:00.000Z'});
 assert.equal(contract.phase,'complete');assert.equal(contract.contract?.kind,'contract');
 assert.equal(contract.estimate?.documentNumber,'DEMO-001');assert.equal(contract.contract?.documentNumber,'CONTRACT-DEMO-001');
 assert.equal(contract.estimate?.signedAt,'2026-12-18T22:00:00.000Z');assert.equal(contract.contract?.signedAt,'2026-12-18T22:02:00.000Z');
 assert.equal(demoSigningReducer(contract,attempt),contract);
});
test('declining the separate contract retains the demo scope receipt without contract signature',()=>{
 const signed=demoSigningReducer(demoSigningReducer(initialDemoSigningState,{type:'start'}),attempt);
 const declined=demoSigningReducer(signed,{type:'decline'});
 assert.equal(declined.phase,'contract-declined');assert.ok(declined.estimate);assert.equal(declined.contract,null);
 assert.equal(demoSigningReducer(declined,{type:'reset'}),initialDemoSigningState);
 assert.equal(demoSigningReducer(initialDemoSigningState,{type:'decline'}).phase,'estimate-declined');
});
test('demo packet recovery validates exact number, shape and versioned local evidence',()=>{
 const scopeSnapshot=exampleCustomerDocument('estimate');
 const packet={id:'packet-test',estimateId:'estimate-1',number:scopeSnapshot.number,version:1,contractText:'Example contract',scopeSnapshot};
 const parsed=readDemoSigningPacket([packet],packet.id);assert.ok(parsed);assert.equal(parsed?.snapshot.total,2100);
 assert.equal(readDemoSigningPacket([packet],'other'),null);
 assert.equal(readDemoSigningPacket([{...packet,scopeSnapshot:{...scopeSnapshot,total:'fake'}}],packet.id),null);
 const estimate=demoSigningReducer(demoSigningReducer(initialDemoSigningState,{type:'start'}),attempt);
 const versioned={packetId:packet.id,estimateId:packet.estimateId,number:packet.number,version:packet.version,...estimate};
 assert.deepEqual(restoreDemoSigningReceipt([versioned],parsed.context,'Sample Customer'),estimate);
 assert.equal(restoreDemoSigningReceipt([{...versioned,version:2}],parsed.context,'Sample Customer'),initialDemoSigningState);
});
