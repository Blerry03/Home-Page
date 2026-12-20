import assert from 'node:assert/strict';
import {test} from 'node:test';
import {acceptsGmailScope,checkedFlow,expectedSender,freshFlow,gmailBase,gmailCallbackPath,gmailConsentUrl,sendScope,senderEmail} from '../lib/business-gmail-oauth.ts';
const base='https://hq.example.com';
test('business Gmail asks for send and identity only, with exact callback and PKCE',()=>{
 const flow=freshFlow('user','workspace');
 const u=new URL(gmailConsentUrl('client',base,flow));
 assert.equal(u.origin,'https://accounts.google.com');
 assert.equal(u.searchParams.get('redirect_uri'),base+gmailCallbackPath);
 assert.equal(u.searchParams.get('scope'),'openid email '+sendScope);
 assert.equal(u.searchParams.get('access_type'),'offline');
 assert.equal(u.searchParams.get('code_challenge_method'),'S256');
 assert.notEqual(u.searchParams.get('code_challenge'),flow.verifier);
 assert.equal(u.searchParams.get('state'),flow.state);
});
test('business Gmail refuses invalid, cross-browser, and expired consent state',()=>{
 const flow=freshFlow('user','workspace',1000);
 assert.deepEqual(checkedFlow(JSON.stringify(flow),flow.state,1001),flow);
 assert.throws(()=>checkedFlow(JSON.stringify(flow),freshFlow('o','p').state,1001));
 assert.throws(()=>checkedFlow(JSON.stringify(flow),flow.state,601000));
 assert.throws(()=>checkedFlow(JSON.stringify(flow),null,1001));
});
test('business Gmail restricts origin, mailbox and scopes',()=>{
 assert.equal(gmailBase(base),base);
 for(const bad of ['http://hq.example.com',base+'/unrelated',base+'?key=abc','https://x@y.example.com'])assert.equal(gmailBase(bad),null);
 assert.equal(expectedSender({email:senderEmail,email_verified:true}),true);
 assert.equal(expectedSender({email:senderEmail,email_verified:false}),false);
 assert.equal(expectedSender({email:'different@example.com',email_verified:true}),false);
 assert.equal(acceptsGmailScope('openid https://www.googleapis.com/auth/userinfo.email '+sendScope),true);
 assert.equal(acceptsGmailScope(sendScope+' https://www.googleapis.com/auth/gmail.readonly'),false);
 assert.equal(acceptsGmailScope('openid email'),false);
});
