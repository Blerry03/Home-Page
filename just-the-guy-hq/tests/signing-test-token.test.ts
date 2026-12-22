import test from 'node:test';
import assert from 'node:assert/strict';
import {issueSigningTestToken,verifySigningTestToken} from '../lib/signing-test-token.ts';
import {signingTestEligible} from '../lib/signing-test-policy.ts';
const id='ad26c84d-159d-41aa-88a3-3fb82198afbb',other='bd26c84d-159d-41aa-88a3-3fb82198afbb';
const now=Date.UTC(2026,11,22),key='synthetic-testing-key',testRecipient='pilot@example.com';

test('signing test links only accept the issued packet, preview key and expiry',()=>{
 const signed=issueSigningTestToken(id,key,now);
 assert.equal(verifySigningTestToken(signed,key,now),id);
 assert.equal(verifySigningTestToken(signed.replace(id,other),key,now),null);
 assert.equal(verifySigningTestToken(signed,'wrong-environment',now),null);
 assert.equal(verifySigningTestToken(signed,key,now+86400000),null);
 assert.equal(verifySigningTestToken(signed,key,now-1),null);
 assert.equal(verifySigningTestToken(signed+'.extra',key,now),null);
 assert.equal(verifySigningTestToken({token:signed},key,now),null);
});

test('pilot is restricted to Blue, explicit test drafts, and estimates',()=>{
 const draft={kind:'estimate',status:'draft',title:'TEST SIGNING - Sample',recipient_email:testRecipient};
 assert.equal(signingTestEligible(draft,testRecipient),true);
 for(const update of [{title:'Live estimate'},{recipient_email:'customer@example.com'},{archived_at:'yesterday'},{kind:'invoice'},{status:'sent'}]){
  assert.equal(signingTestEligible({...draft,...update},testRecipient),false);
 }
});
