import {test} from 'node:test';
import assert from 'node:assert/strict';
import {composeMessageKind,createDemoMessage,filterMessageClients,messageBodyError,messageKindLabel,readDemoMessages,visibleCustomerMessages} from '../lib/customer-messaging.ts';
const now='2026-12-18T20:00:00.000Z';
test('compose identifies demo replies and real unsent drafts without claiming delivery',()=>{
 assert.equal(composeMessageKind('reply',true),'demo_outbound');
 assert.equal(composeMessageKind('reply',false),'outbound_draft');
 assert.equal(composeMessageKind('note',false),'internal_note');
 assert.match(messageKindLabel('demo_outbound'),/not delivered/);
 assert.match(messageKindLabel('outbound_draft'),/Unsent/);
 assert.match(messageKindLabel('internal_note'),/not customer-facing/);
});
test('demo messages remain synthetic, separated by customer and workspace',()=>{
 const a=createDemoMessage('c1','  Test reply  ','reply','a',now);
 const note=createDemoMessage('c1','Private handoff','note','b',now);
 const incoming=createDemoMessage('c2','Simulated message','simulate','c',now);
 assert.equal(a.body,'Test reply');assert.equal(a.kind,'demo_outbound');assert.equal(incoming.kind,'demo_inbound');
 assert.deepEqual(visibleCustomerMessages([incoming,note,a,{...a,organization_id:'other'}],'demo','c1'),[a,note]);
 assert.equal(visibleCustomerMessages([a],'other','c1').length,0);
 assert.throws(()=>createDemoMessage('c1',' ','note','bad',now),/Enter a message/);
 assert.match(messageBodyError('x'.repeat(4001)),/4,000/);
});
test('demo storage never copies non-demo rows and customer filters normalize phones',()=>{
 assert(readDemoMessages(null).length>0);
 assert.deepEqual(readDemoMessages('this is not JSON'),[]);
 const row=createDemoMessage('c1','Example','note','a',now);
 assert.deepEqual(readDemoMessages(JSON.stringify([row,{...row,id:'b',organization_id:'real'},{}])),[row]);
 const clients=[{id:'c1',organization_id:'demo',name:'Sample Homeowner',phone:'(555) 010-0101'},{id:'c2',organization_id:'other',name:'Sample Business',phone:null}];
 assert.equal(filterMessageClients(clients,'demo','homeowner').length,1);
 assert.equal(filterMessageClients(clients,'demo','555010').length,1);
 assert.equal(filterMessageClients(clients,'demo','Business').length,0);
});
