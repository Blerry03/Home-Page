import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exampleCustomerMessages,conversationRows,readConversationPrefs,conversationPrefsKey} from '../lib/customer-messaging.ts';
test('starred conversations stay first while only unviewed incoming messages count as unread',()=>{
 const clients=[{id:'c1',name:'Alpha',organization_id:'demo',phone:null},{id:'c2',name:'Bravo',organization_id:'demo',phone:null},{id:'outsider',name:'Other',organization_id:'other',phone:null}];
 const messages=exampleCustomerMessages();
 const latest=conversationRows(clients,messages,'demo',{stars:[],seen:[]});
 assert.deepEqual(latest.map(x=>[x.client.id,x.unread]),[['c2',true],['c1',true]]);
 const prefs=readConversationPrefs(JSON.stringify({stars:['c1','c1'],seen:[['c1','msg-c1-demo-1']]}));
 assert.deepEqual(conversationRows(clients,messages,'demo',prefs).map(x=>[x.client.id,x.unread]),[['c1',false],['c2',true]]);
 const newer={...messages[0],id:'new',created_at:'2026-12-20T00:00:00Z'};
 assert.equal(conversationRows(clients,[...messages,newer],'demo',prefs)[0].unread,true);
 assert.notEqual(conversationPrefsKey('demo','first'),conversationPrefsKey('demo','second'));
});
