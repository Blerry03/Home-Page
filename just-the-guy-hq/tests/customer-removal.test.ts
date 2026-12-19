import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoStore,emptyStore} from '../lib/data.ts';
import {customerRemovalBlock} from '../lib/customer-removal.ts';
test('contact-only demo removal is allowed, but connected work and addresses are protected',()=>{
 const demo=demoStore(),client=demo.clients[0];
 assert.match(customerRemovalBlock(demo,client.id,'demo',true)||'',/jobs?|invoice/);
 const simple={...emptyStore(),clients:[client],contacts:demo.contacts.filter(c=>c.client_id===client.id)};
 assert.equal(customerRemovalBlock(simple,client.id,'demo',true),null);
 assert.match(customerRemovalBlock(simple,client.id,'demo',false)||'',/contact/);
 assert.match(customerRemovalBlock({...simple,properties:demo.properties},client.id,'demo',true)||'',/service propert/);
});
