import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {demoStore} from '../lib/data.ts';
import {validateInquiryContact,inquiryMatch,makeDemoInquiry,demoCustomerForInquiry} from '../lib/website-inquiries.ts';
import {mapDudaPayload,mapRelayPayload,validRelaySignature,validDudaToken} from '../lib/website-inquiry-server.ts';
const contact={firstName:'Synthetic',lastName:'Homeowner',email:' approvals@EXAMPLE.com ',phone:'+1 (555) 010-0131',serviceAddress:'123 Example St, Owosso, MI 48867',message:'Request for fictional gutter project',submittedAt:'2026-12-18 12:00'};
test('normalizes exact email and phone without merging on name',()=>{
 const data=validateInquiryContact(contact);
 assert.equal(data.email,'approvals@example.com');
 assert.deepEqual(inquiryMatch(demoStore(),data).map(c=>c.id),['c1']);
 assert.deepEqual(inquiryMatch(demoStore(),{email:'new@example.invalid',phone:''}),[]);
 for(const field of ['firstName','email','phone','serviceAddress','message'] as const)assert.throws(()=>validateInquiryContact({...contact,[field]:' '}));
});
test('synthetic inquiry retries are idempotent; repeated potential contact must be reviewed',()=>{
 const store=demoStore();
 const a=makeDemoInquiry(store,contact,'sample-event',[]),b=makeDemoInquiry(store,contact,'sample-event',[a.inquiry]);
 assert.equal(b.duplicate,true);assert.equal(a.inquiry.id,b.inquiry.id);
 assert.equal(a.inquiry.service_address,contact.serviceAddress);
 assert.throws(()=>makeDemoInquiry(store,{...contact,serviceAddress:'Somewhere else'},'sample-event',[a.inquiry]),/different data/);
 assert.throws(()=>makeDemoInquiry(store,{...contact,message:'Different request'},'sample-event',[a.inquiry]),/different data/);
 assert.throws(()=>demoCustomerForInquiry(store,a.inquiry),/matching contact already exists/i);
 const c=makeDemoInquiry(store,{...contact,email:'new@example.invalid',phone:'5550109898'},'different-event',[]);
 const created=demoCustomerForInquiry(store,c.inquiry);assert.equal(created.contact.client_id,created.customer.id);
 assert.equal(created.contact.email,'new@example.invalid');
});
test('documented Duda fields map and exact retries have stable digest',()=>{
 const form={'Form Title':'Contact Us','Submission Date':'12/18/2026 12:00:00','First Name':'Synthetic','Last Name':'Test',Email:'example@example.invalid',Phone:'5550101234','Service Address':'123 Fixture Rd, Durand, MI',Message:'Demo request'};
 const a=mapDudaPayload(form,'Contact Us'),b=mapDudaPayload({...form},'Contact Us');
 assert.equal(a.externalId,b.externalId);
 assert.equal(a.contact.serviceAddress,form['Service Address']);
 assert.notEqual(a.externalId,mapDudaPayload({...form,'Service Address':'Different address'},'Contact Us').externalId);
 assert.notEqual(a.externalId,mapDudaPayload({...form,Message:'Different request'},'Contact Us').externalId);
 assert.throws(()=>mapDudaPayload(form,'Wrong form'),/Unknown form/);
 assert.throws(()=>mapRelayPayload({external_id:'event id with spaces'}),/submission ID/);
});
test('HMAC authentication binds raw body and timestamp; native capability compares token',()=>{
 const body=Buffer.from('{"test":"synthetic"}'),ts='1797610000',secret='a'.repeat(43);
 const signature=createHmac('sha256',secret).update(ts+'.').update(body).digest('hex');
 const now=Number(ts)*1000;
 assert(validRelaySignature(body,ts,signature,secret,now));
 assert(!validRelaySignature(Buffer.from('{}'),ts,signature,secret,now));
 assert(!validRelaySignature(body,ts,signature,secret,now+360000));
 assert(!validRelaySignature(body,ts,'00',secret,now));
 assert(validDudaToken(secret,secret));assert(!validDudaToken('b'.repeat(43),secret));assert(!validDudaToken('short','short'));
});
