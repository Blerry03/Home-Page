import {NextRequest,NextResponse} from 'next/server';
import {authenticate,decrypt,googleReady,tokenRequest} from '../../../../lib/google-server';
import {billingLineTotals} from '../../../../lib/billing-money';
import {validBillingEmail} from '../../../../lib/billing-delivery';
import {loadBillingDocument,makeBillingPdf} from '../../../../lib/billing-pdf-server';
import {makeBillingMime,type BillingAttachment} from '../../../../lib/billing-mime';
import {loadPropertyPhotoAttachments} from '../../../../lib/property-photos-server';

export const runtime='nodejs';
const businessEmail='justtheguyguttersandexterior@gmail.com';
const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const h=(value:unknown)=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const failure=(error:string,status:number)=>NextResponse.json({error},{status});
export async function POST(req:NextRequest){
 try{
  if(!googleReady)return failure('Business email is not configured on this deployment. The draft is still saved; use Preview / Print PDF to send it separately.',503);
  const {db,user,orgId}=await authenticate(req);
  const input=await req.json().catch(()=>null);
  if(typeof input?.documentId!=='string'||!uuid.test(input.documentId))return failure('Choose a valid estimate or invoice.',400);
  const photoIds:unknown=input.photoIds??[];
  if(!Array.isArray(photoIds)||photoIds.length>8||photoIds.some(id=>typeof id!=='string'||!uuid.test(id))||new Set(photoIds).size!==photoIds.length)return failure('Choose up to eight different property photos.',400);
  const data=await loadBillingDocument(db,input.documentId,orgId);
  if(!data)return failure('This document is not available in your HQ account.',404);
  const {doc,items,payments,client,property}=data;
  if(doc.status==='void')return failure('A void document cannot be emailed.',409);
  const recipient=typeof doc.recipient_email==='string'?doc.recipient_email.trim():'';
  if(!validBillingEmail(recipient))return failure('Add a valid recipient email to this document before sending.',400);
  if(input.expectedRecipient!==recipient)return failure('The saved recipient changed. Open the document, verify the address and try again.',409);
  if(!doc.issue_date||!items.length)return failure('Add an issue date and at least one line item before sending.',422);
  if(photoIds.length&&(doc.kind!=='invoice'||!doc.property_id||!property))return failure('Photos can only be attached to invoices with a saved property.',400);
  const {data:connection,error:connectionError}=await db.from('google_calendar_connections').select('refresh_token_ciphertext').eq('user_id',user.id).eq('organization_id',orgId).maybeSingle();
  if(connectionError||!connection?.refresh_token_ciphertext)return failure('Connect the business Google account in HQ before sending.',409);
  let access;
  try{access=await tokenRequest(new URLSearchParams({grant_type:'refresh_token',refresh_token:decrypt(connection.refresh_token_ciphertext)}));}
  catch{return failure('Business Google access expired or is unavailable. Reconnect Google in HQ and approve Gmail sending.',409);}
  const profile=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+access.access_token},cache:'no-store'});
  const identity=await profile.json().catch(()=>({}));
  if(!profile.ok||typeof identity.email!=='string'||identity.email.toLowerCase()!==businessEmail||identity.email_verified!==true)return failure('Reconnect Google using the verified Just The Guy business Gmail account.',409);

  // Render in this server invocation. A protected Vercel preview rejects self-fetches.
  const pdf=await makeBillingPdf(data);
  let photos:BillingAttachment[]=[];
  try{if(photoIds.length)photos=await loadPropertyPhotoAttachments(db,orgId,doc.property_id,photoIds);}
  catch(e){return failure(e instanceof Error?e.message:'A selected property photo is unavailable.',422);}
  const labels=doc.kind==='invoice'?{label:'Invoice',due:'Due date'}:{label:'Estimate',due:'Expires'};
  const total=items.reduce((sum,item)=>sum+billingLineTotals(item).total,0);
  const paid=payments.reduce((sum,item)=>sum+Number(item.amount),0);
  const date=doc.kind==='invoice'?doc.due_date:doc.expiration_date||doc.due_date;
  const address=property?[property.address_line1,property.city,property.state,property.postal_code].filter(Boolean).join(', '):'';
  const lines=[client?.name?'Hello '+client.name+',':'Hello,','',`Please see the attached ${labels.label.toLowerCase()} for ${doc.title}.`,`${labels.label} #${doc.number}: ${money(total)}`,...(doc.kind==='invoice'&&paid?[`Balance due: ${money(Math.max(0,total-paid))}`]:[]),...(date?[`${labels.due}: ${date}`]:[]),...(address?[`Service address: ${address}`]:[]),...(photos.length?[`${photos.length} job photo(s) attached.`]:[]),'','Thank you,','Just The Guy Gutters & Exteriors','517-885-8953'];
  const raw=makeBillingMime({sender:businessEmail,recipient,subject:`${labels.label} ${doc.number} | Just The Guy Gutters & Exteriors`,text:lines.join('\n'),html:`<div style="max-width:620px;font:15px/1.55 Arial,sans-serif;color:#173659;border-top:4px solid #309550;padding:18px"><strong>Just The Guy Gutters &amp; Exteriors</strong><p>${lines.map(h).join('<br>')}</p></div>`,attachments:[{filename:pdf.filename,mimeType:'application/pdf',bytes:pdf.bytes},...photos]});
  let sent:Response;
  try{sent=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:'Bearer '+access.access_token,'Content-Type':'application/json'},body:JSON.stringify({raw}),cache:'no-store'});}
  catch{return failure('Gmail did not confirm delivery. Check Sent mail before trying again.',502);}
  const sentData=await sent.json().catch(()=>({}));
  if(!sent.ok){
   if(sent.status===401||sent.status===403)return failure('Gmail sending access is not active. Reconnect Google in HQ and approve Gmail sending.',409);
   return failure(`Gmail did not confirm delivery (${sent.status}). Check Sent mail before trying again.`,502);
  }
  if(typeof sentData.id!=='string')return failure('Gmail did not return a message ID. Check Sent mail before trying again.',502);
  let statusSaved=true;
  if(doc.status==='draft'){
   try{const {data:updated,error}=await db.from('documents').update({status:'sent'}).eq('id',doc.id).eq('organization_id',orgId).eq('status','draft').select('id').maybeSingle();statusSaved=!error&&Boolean(updated);}
   catch{statusSaved=false;}
  }
  return NextResponse.json({sent:true,recipient,documentStatusSaved:statusSaved,messageId:sentData.id});
 }catch(error){
  return failure(error instanceof Error?error.message:'Unable to prepare this document. Check Sent mail before retrying.',400);
 }
}
