import {createClient} from '@supabase/supabase-js';
import {randomUUID} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import {admin,authenticate} from '../../../lib/google-server';
import {HqAuthFailure} from '../../../lib/hq-auth-failure';
import {businessGmailAccess,gmailSettings} from '../../../lib/business-gmail-server';
import {makeBillingMime} from '../../../lib/billing-mime';
import {issueSigningTestToken,uuid,verifySigningTestToken} from '../../../lib/signing-test-token';

import {signingTestEligible,testContract,testTitlePrefix} from '../../../lib/signing-test-policy';

export const runtime='nodejs';
export const dynamic='force-dynamic';
import {validBillingEmail} from '../../../lib/billing-delivery';

const testRecipient=process.env.HQ_SIGNING_TEST_RECIPIENT?.trim().toLowerCase()||'';
const company='justtheguyguttersandexterior@gmail.com';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
const fail=(error:string,status:number)=>reply({error},status);
const unavailable=()=>fail('This signing test link is unavailable or has expired.',404);
const packetColumns='id,organization_id,estimate_id,version,recipient_email,scope_snapshot,scope_hash,special_order_snapshot,special_order_hash,contract_snapshot,contract_hash';
const eventColumns='kind,signed_at,signer_name';

export async function GET(req:NextRequest){
 if(!gmailSettings())return fail('Email signing tests are not configured for this preview.',503);
 try {
  const {db,orgId}=await authenticate(req);
  if(!validBillingEmail(testRecipient))return fail('HQ_SIGNING_TEST_RECIPIENT must be set on this Preview before testing.',503);
  const {data,error}=await db.from('hq_business_gmail_connections').select('organization_id').eq('organization_id',orgId).maybeSingle();
  if(error)return fail('Could not verify Gmail connection.',503);
  return reply({recipient:testRecipient,gmailConnected:Boolean(data)});
 }catch(e){return e instanceof HqAuthFailure?fail(e.message,e.status):fail('Signing setup is temporarily unavailable.',503);}
}

export async function POST(req:NextRequest){
 const config=gmailSettings(),key=process.env.GOOGLE_TOKEN_ENCRYPTION_KEY?.trim();
 if(!config||!key||!validBillingEmail(testRecipient))return fail('Email signing tests are not configured for this preview.',503);
 if(req.headers.get('origin')!==config.base)return fail('Open the signing test from the HQ preview.',403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return fail('Invalid signing test request.',400);
 const raw=await req.text().catch(()=> '');
 if(raw.length>4000)return fail('Signing test request is too large.',413);
 let input;
 try{input=JSON.parse(raw);}catch{return fail('Invalid signing test request.',400);}

 try{
  if(input?.action==='send'){
   const {db,orgId}=await authenticate(req);
   if(input.confirmRecipient!==testRecipient||typeof input.documentId!=='string'||!uuid.test(input.documentId))return fail('Confirm the test address and select a saved test estimate.',400);
   const {data:doc,error:docError}=await db.from('documents').select('kind,status,title,recipient_email,archived_at').eq('organization_id',orgId).eq('id',input.documentId).maybeSingle();
   if(docError)return fail('Could not load the saved test estimate.',503);
   if(!doc||!signingTestEligible(doc,testRecipient))return fail('Create a new draft estimate with fake details, a title beginning TEST SIGNING - and Blue’s personal email as recipient.',422);
   let access;
   try{access=await businessGmailAccess(db,orgId);}catch{return fail('Connect business Gmail in HQ before sending the signing test.',409);}
   const url=process.env.NEXT_PUBLIC_SUPABASE_URL,anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
   if(!url||!anon)return fail('Staff signing access is not configured.',503);
   // Packet creation uses the staff identity and existing database permissions.
   const staff=createClient(url,anon,{global:{headers:{Authorization:req.headers.get('authorization')!}},auth:{persistSession:false,autoRefreshToken:false}});
   const {data:packetId,error:prepareError}=await staff.rpc('hq_prepare_signing_packet',{org:orgId,estimate_id:input.documentId,contract_text:testContract});
   if(prepareError||typeof packetId!=='string'||!uuid.test(packetId))return fail('Could not prepare the test packet. Confirm it has valid saved line items and current dates.',422);
   // Re-check the immutable packet, not just data fetched before the RPC.
   const {data:prepared}=await db.from('signing_packets').select('recipient_email,scope_snapshot,contract_snapshot').eq('id',packetId).eq('organization_id',orgId).maybeSingle();
   if(prepared?.recipient_email!==testRecipient||!prepared.scope_snapshot?.title?.startsWith(testTitlePrefix)||prepared.contract_snapshot?.contract_text!==testContract)return fail('The saved estimate changed; no email was sent.',409);
   const link=new URL('/signing-test',config.base);
   link.hash=issueSigningTestToken(packetId,key);
   const body='This is a private signing test. No work or payment is authorized. Open the link within 24 hours and complete the separate signing steps on your phone.';
   const rawMail=makeBillingMime({sender:company,recipient:testRecipient,subject:'TEST ONLY: Just The Guy estimate signing',text:body+'\n\n'+link.href,html:'<p>'+body+'</p><p><a href="'+link.href+'">Open signing test</a></p>',attachments:[]});
   const sent=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({raw:rawMail}),cache:'no-store',signal:AbortSignal.timeout(12000)}).catch(()=>null);
   if(!sent)return fail('Gmail did not confirm the send. Check Sent mail before trying again.',502);
   if(!sent.ok)return fail('Gmail rejected the signing test. No delivery was confirmed.',502);
   return reply({sent:true});
  }
  if(input?.action!=='view'&&input?.action!=='sign')return fail('Invalid signing test request.',400);
  const id=verifySigningTestToken(input.token,key);
  if(!id)return unavailable();
  const db=admin();
  const {data:p,error:packetError}=await db.from('signing_packets').select(packetColumns).eq('id',id).eq('recipient_email',testRecipient).maybeSingle();
  if(packetError)return fail('Signing is temporarily unavailable.',503);
  if(!p||p.contract_snapshot?.contract_text!==testContract||!p.scope_snapshot?.title?.startsWith(testTitlePrefix))return unavailable();
  const [{data:latest,error:latestError},{data:source,error:sourceError}]=await Promise.all([
   db.from('signing_packets').select('id').eq('organization_id',p.organization_id).eq('estimate_id',p.estimate_id).order('version',{ascending:false}).limit(1).maybeSingle(),
   db.from('documents').select('kind,status,title,recipient_email,archived_at').eq('organization_id',p.organization_id).eq('id',p.estimate_id).maybeSingle(),
  ]);
  if(latestError||sourceError)return fail('Signing is temporarily unavailable.',503);
  if(latest?.id!==p.id||!source||!signingTestEligible(source,testRecipient))return unavailable();
  const steps=[
   {kind:'scope',snapshot:p.scope_snapshot,hash:p.scope_hash},
   ...(p.special_order_snapshot?[{kind:'special_order',snapshot:p.special_order_snapshot,hash:p.special_order_hash}]:[]),
   {kind:'contract',snapshot:p.contract_snapshot,hash:p.contract_hash},
  ];
  const getEvents=async()=>db.from('signing_events').select(eventColumns).eq('packet_id',id).eq('organization_id',p.organization_id).order('signed_at');
  let events=await getEvents();
  if(events.error)return fail('Signing is temporarily unavailable.',503);
  if(input.action==='sign'){
   const name=typeof input.name==='string'?input.name.trim():'';
   const step=steps.find(s=>!events.data?.some(e=>e.kind===s.kind));
   if(!step||input.kind!==step.kind||input.hash!==step.hash||input.consent!==true||name.length<2||name.length>160)return fail('Review this step and explicitly confirm before signing.',409);
   // A link demonstrates possession, not identity. Evidence is deliberately marked TEST.
   const {error}=await db.rpc('hq_record_signing_event',{packet_id:id,kind:step.kind,snapshot_hash:step.hash,signer_name:name,signer_email:testRecipient,consent:true,consent_text:step.snapshot.consent_text,verification_ref:'test-email-link:'+randomUUID()});
   if(error)return fail('Signature could not be recorded. Confirm the same name and that the estimate has not changed or expired.',409);
   events=await getEvents();
   if(events.error)return fail('Signature saved, but the receipt could not be loaded. Reopen the link to review it.',503);
  }
  return reply({steps,events:events.data});
 }catch(e){
  if(e instanceof HqAuthFailure)return fail(e.message,e.status);
  return fail('Signing is temporarily unavailable.',503);
 }
}
