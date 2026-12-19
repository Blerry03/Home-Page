import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isGoogleClientId,verifyPreviewSender,deliverPreviewMime,preparePreviewMime,previewSender,explainGmailError} from '../lib/preview-gmail.ts';
test('preview may authorize only a real-format Google OAuth client ID and business identity',async()=>{
 assert(isGoogleClientId('1234567890-example.apps.googleusercontent.com'));assert(!isGoogleClientId('not-a-secret'));
 await assert.rejects(verifyPreviewSender('fake',async()=>Response.json({email:'wrong@example.com',email_verified:true})),/business Gmail/);
 await assert.rejects(verifyPreviewSender('fake',async()=>Response.json({email:previewSender,email_verified:false})),/business Gmail/);
 await verifyPreviewSender('fake',async()=>Response.json({email:previewSender,email_verified:true}));
});
test('Gmail send requires confirmation, preserves recipient and never retries',async()=>{
 let calls=0;
 const fake:typeof fetch=async(url,options)=>{calls++;assert.equal(url,'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');assert.equal((options?.headers as Record<string,string>).Authorization,'Bearer fake');assert.deepEqual(JSON.parse(String(options?.body)),{raw:'example'});return Response.json({id:'provider-message-id'});};
 assert.equal(await deliverPreviewMime('fake','example',fake),'provider-message-id');assert.equal(calls,1);
 await assert.rejects(deliverPreviewMime('fake','example',async()=>Response.json({error:{errors:[{reason:'insufficientPermissions'}]}}, {status:403})),/permission/);
 await assert.rejects(deliverPreviewMime('fake','example',async()=>Response.json({})),/did not confirm/);
});
test('sample estimate MIME contains real PDF and separate clearly labeled contract attachment',async()=>{
 const data={doc:{kind:'estimate' as const,number:'TEST-100',title:'Gutter repair',issue_date:'2026-12-18',amount:100},items:[{item_name:'Gutter repair',description:'Repair',quantity:1,unit:'each',unit_price:100,tax_rate:0}],payments:[],client:{name:'Sample customer'}};
 const mime=Buffer.from(await preparePreviewMime(data,'sample@example.com'),'base64url').toString();
 assert.match(mime,/To: <sample@example.com>/);assert.match(mime,/filename="TEST-Estimate-TEST-100.pdf"/);assert.match(mime,/filename="TEST-Service-agreement.pdf"/);
 assert.match(mime,/Content-Type: application\/pdf/);
 await assert.rejects(preparePreviewMime(data,'invalid'),/valid recipient/);
});

test('Gmail API disabled reports verified numeric project and separate reasons',()=>{
 const disabled=explainGmailError(403,{error:{errors:[{reason:'accessNotConfigured'}],details:[{reason:'SERVICE_DISABLED',metadata:{consumer:'projects/1234567890',service:'gmail.googleapis.com'}}]}});
 assert.match(disabled.message,/not enabled.*project number 1234567890/);assert.equal(disabled.reconnect,true);
 assert.match(explainGmailError(403,{error:{details:[{reason:'ACCESS_TOKEN_SCOPE_INSUFFICIENT'}]}}).message,/send permission/);
 assert.match(explainGmailError(403,{error:{errors:[{reason:'rateLimitExceeded'}]}}).message,/limited email sending/);
 assert.match(explainGmailError(403,{error:{errors:[{reason:'domainPolicy'}]}}).message,/account policy/);
 assert.doesNotMatch(explainGmailError(403,{error:{message:'private token',errors:[{reason:'secret token with spaces'}]}}).message,/private token|secret token/);
});
test('emailed estimate links to the exact browser-local test packet, without document data in the URL',async()=>{
 const data={doc:{kind:'estimate' as const,number:'TEST-104',title:'Gutter repair',issue_date:'2026-12-18',amount:100,special_order:true,special_order_details:'Test special order'},items:[{item_name:'Gutter repair',description:'Repair',quantity:1,unit:'each',unit_price:100,tax_rate:0}],payments:[],client:{name:'Sample customer'}};
 const m=new Map<string,string>();
 const raw=await preparePreviewMime(data,'sample@example.com',[],{origin:'https://preview.example.com',estimateId:'test-estimate',storage:{getItem:k=>m.get(k)||null,setItem:(k,v)=>{m.set(k,v)}}});
 const mime=Buffer.from(raw,'base64url').toString();
 const part= mime.match(/Content-Type: text\/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/);
 assert(part);const text=Buffer.from(part[1],'base64').toString();
 const match=text.match(/https:\/\/preview\.example\.com\/customer-document\?demo=estimate&packet=([0-9a-f-]+)/);
 assert(match);assert.match(text,/same browser profile/);
 const packet=JSON.parse(m.get('jtg-demo-signing-packets-v1')||'[]')[0];
 assert.equal(packet.id,match[1]);assert.equal(packet.scopeSnapshot.number,'TEST-104');assert.equal(packet.scopeSnapshot.total,100);assert.equal(packet.specialOrder.details,'Test special order');assert.match(packet.contractText,/DEMONSTRATION ONLY/);
 const htmlPart=mime.match(/Content-Type: text\/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/);assert(htmlPart);assert.match(Buffer.from(htmlPart[1],'base64').toString(),/Review &amp; Sign \(Demo\)/);
});
