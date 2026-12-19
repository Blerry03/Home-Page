import assert from 'node:assert/strict';
import test from 'node:test';
import {businessGmail,buildCustomerMail,customerEmail,parseCustomerMail,readCustomerGmail,sendCustomerGmail} from '../lib/customer-gmail.ts';
const customer='customer@example.com';
const make=(options:{id?:string;from?:string;to?:string;cc?:string;replyTo?:string;labels?:string[]}={})=>({
 id:options.id||'123',threadId:'thread-1',internalDate:'1735000000000',labelIds:options.labels||['INBOX','UNREAD'],payload:{mimeType:'multipart/alternative',headers:Object.entries({From:options.from||('Example Customer <'+customer+'>'),To:options.to||businessGmail,Subject:'Gutter project', 'Message-ID':'<abc@example.com>',Cc:options.cc||'', 'Reply-To':options.replyTo||''}).map(([name,value])=>({name,value})),parts:[{mimeType:'text/plain',body:{data:Buffer.from('Do the downspouts come with it?').toString('base64url')}},{mimeType:'text/html',body:{data:'ignored'}}]}
});
test('only exact one-to-one customer mail; no unrelated mail, groups or draft mail',()=>{
 assert.equal(parseCustomerMail(make(),customer)?.incoming,true);
 assert.equal(parseCustomerMail(make(),customer)?.body,'Do the downspouts come with it?');
 assert.equal(parseCustomerMail(make({to:customer,from:businessGmail,labels:['SENT']}),customer)?.incoming,false);
 assert.equal(parseCustomerMail(make({to:customer,from:businessGmail}),customer),null);
 for(const change of [{from:'other@example.com'},{to:'other@example.com'},{cc:'other@example.com'},{labels:['TRASH']},{labels:['DRAFT']},{from:'other@example.com, Example <customer@example.com>'}]){
  assert.equal(parseCustomerMail(make(change),customer),null);
 }
 assert.equal(parseCustomerMail(make({replyTo:'other@example.com'}),customer)?.messageId,'');
 assert.equal(customerEmail(businessGmail),'');
 assert.equal(customerEmail('test@domain.com} OR {'),'');
});
test('Gmail read uses a narrow address query and only returns matching messages',async()=>{
 const urls:string[]=[];
 const mock:typeof fetch=async input=>{
  const url=new URL(String(input));urls.push(url.toString());
  if(url.pathname.endsWith('/messages')){assert.equal(url.searchParams.get('q'),'{from:customer@example.com to:customer@example.com} -in:spam -in:trash -in:drafts');return Response.json({messages:[{id:'123'},{id:'other'},{id:'123'},{id:'../../profile'}]});}
  return Response.json(url.pathname.endsWith('/123')?make():make({id:'other',from:'other@example.com'}));
 };
 const rows=await readCustomerGmail('token',customer,mock);
 assert.equal(rows.length,1); assert.equal(urls.length,4); assert.ok(!urls.some(u=>u.includes('/other?format=full')));
});
test('outbound MIME uses the business sender, one recipient, and valid Gmail reply headers',async()=>{
 assert.throws(()=>buildCustomerMail(customer,'Title\r\nCc: other@example.com','Body'));
 const parsed=parseCustomerMail(make(),customer)!;
 const payload=buildCustomerMail(customer,'Ignored','Reply back',parsed);
 const mime=Buffer.from(payload.raw,'base64url').toString();
 assert.match(mime,/To: <customer@example\.com>/);
 assert.ok(mime.includes('From: Just The Guy Gutters & Exteriors <'+businessGmail+'>'));
 assert.match(mime,/In-Reply-To: <abc@example\.com>/);assert.match(mime,/References: <abc@example\.com>/);
 assert.equal(payload.threadId,'thread-1');
 const req:typeof fetch=async(input,init)=>{
  assert.match(String(input),/\/messages\/send$/);
  assert.equal(init?.method,'POST');
  assert.deepEqual(JSON.parse(String(init?.body)),payload);
  return Response.json({id:'sent-1'});
 };
 assert.equal(await sendCustomerGmail('token',payload,req),'sent-1');
 await assert.rejects(sendCustomerGmail('token',payload,async()=>{throw Error('connection lost')}),/Check Sent/);
});
