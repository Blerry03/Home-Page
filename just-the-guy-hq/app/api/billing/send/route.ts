import {NextRequest,NextResponse} from 'next/server';
import {HqAuthFailure} from '../../../../lib/hq-auth-failure';
import {authenticate,createDocumentShareToken,decrypt,googleReady,tokenRequest} from '../../../../lib/google-server';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {renderBillingEmail} from '../../../../lib/billing-email-template';
import {billingLineTotals} from '../../../../lib/billing-money';
import {validBillingEmail} from '../../../../lib/billing-delivery';
import {loadBillingDocument,makeBillingPdf} from '../../../../lib/billing-pdf-server';
import {makeBillingMime,type BillingAttachment} from '../../../../lib/billing-mime';
import {businessGmailAccess,GmailConnectionError,gmailPreviewEnabled,gmailSettings} from '../../../../lib/business-gmail-server';
import {canEmailEstimatePdf,estimatePdfDocument,estimatePdfNotice} from '../../../../lib/estimate-pdf-delivery';
import {loadPropertyPhotoAttachments} from '../../../../lib/property-photos-server';

export const runtime='nodejs';
const businessEmail='justtheguyguttersandexterior@gmail.com';
const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const failure=(error:string,status:number)=>NextResponse.json({error},{status});
export async function POST(req:NextRequest){
 try{
  const dedicatedGmail=gmailPreviewEnabled();
  if(dedicatedGmail?!gmailSettings():!googleReady)return failure('Business email is not configured on this deployment. The draft is still saved; use Preview / Print PDF to send it separately.',503);
  const {db,user,orgId}=await authenticate(req);
  const input=await req.json().catch(()=>null);
  if(typeof input?.documentId!=='string'||!uuid.test(input.documentId))return failure('Choose a valid estimate or invoice.',400);
  const photoIds:unknown=input.photoIds??[];
  if(!Array.isArray(photoIds)||photoIds.length>8||photoIds.some(id=>typeof id!=='string'||!uuid.test(id))||new Set(photoIds).size!==photoIds.length)return failure('Choose up to eight different property photos.',400);
  const data=await loadBillingDocument(db,input.documentId,orgId);
  if(!data)return failure('This document is not available in your HQ account.',404);
  const {doc,items,payments,client,property}=data;
  if(doc.archived_at)return failure('Restore this document from Deleted records before sending it.',409);
  if(doc.status==='void')return failure('A void document cannot be emailed.',409);
  const estimate=doc.kind==='estimate';
  if(estimate&&!canEmailEstimatePdf(dedicatedGmail&&Boolean(gmailSettings()),input.deliveryMode))return failure('Direct estimate email requires the HQ business Gmail connection and PDF-only confirmation. No email was sent.',409);
  if(!estimate&&input.deliveryMode!==undefined)return failure('This delivery option is only for estimates.',400);
  const recipient=typeof doc.recipient_email==='string'?doc.recipient_email.trim():'';
  if(!validBillingEmail(recipient))return failure('Add a valid recipient email to this document before sending.',400);
  if(input.expectedRecipient!==recipient)return failure('The saved recipient changed. Open the document, verify the address and try again.',409);
  if(!doc.issue_date||!items.length)return failure('Add an issue date and at least one line item before sending.',422);
  if(photoIds.length&&(doc.kind!=='invoice'||!doc.property_id||!property))return failure('Photos can only be attached to invoices with a saved property.',400);
  let accessToken:string;
  if(dedicatedGmail){
   try{accessToken=await businessGmailAccess(db,orgId);}
   catch(e){return failure(e instanceof GmailConnectionError?e.message:'Business Gmail is unavailable. Reconnect it from HQ.',409);}
  }else{
  const {data:connection,error:connectionError}=await db.from('google_calendar_connections').select('refresh_token_ciphertext').eq('user_id',user.id).eq('organization_id',orgId).maybeSingle();
  if(connectionError||!connection?.refresh_token_ciphertext)return failure('Connect the business Google account in HQ before sending.',409);
  let access;
  try{access=await tokenRequest(new URLSearchParams({grant_type:'refresh_token',refresh_token:decrypt(connection.refresh_token_ciphertext)}));}
  catch{return failure('Business Google access expired or is unavailable. Reconnect business Gmail in HQ and approve sending.',409);}
  const profile=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+access.access_token},cache:'no-store'});
  const identity=await profile.json().catch(()=>({}));
  if(!profile.ok||typeof identity.email!=='string'||identity.email.toLowerCase()!==businessEmail||identity.email_verified!==true)return failure('Reconnect Google using the verified Just The Guy business Gmail account.',409);
   accessToken=access.access_token;
  }

  // Render in this server invocation. A protected Vercel preview rejects self-fetches.
  const pdf=await makeBillingPdf(estimate?{...data,doc:estimatePdfDocument(doc)}:data);
  let photos:BillingAttachment[]=[];
  try{if(photoIds.length)photos=await loadPropertyPhotoAttachments(db,orgId,doc.property_id,photoIds);}
  catch(e){return failure(e instanceof Error?e.message:'A selected property photo is unavailable.',422);}
  const total=items.reduce((sum,item)=>sum+billingLineTotals(item).total,0);
  const paid=payments.reduce((sum,item)=>sum+Number(item.amount),0);
  const deadline=doc.kind==='invoice'?doc.due_date:doc.expiration_date||doc.due_date;
  const date=deadline&&/^\d{4}-\d{2}-\d{2}$/.test(deadline)?new Date(deadline+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'}):deadline||'';
  const address=property?[property.address_line1,property.city,property.state,property.postal_code].filter(Boolean).join(', '):'';
  let logo:Buffer|undefined;
  try{logo=await readFile(path.join(process.cwd(),'public','jtg-email-logo.png'));}catch{}
  // Only enable customer links for an explicitly configured, verified deployment.
  // The private preview must remain protected and must never share another environment's documents.
  let viewUrl:string|undefined;
  if(!estimate&&process.env.CUSTOMER_DOCUMENT_BASE_URL){
   const base=new URL(process.env.CUSTOMER_DOCUMENT_BASE_URL);
   if(base.protocol!=='https:'||base.username||base.password)throw Error('Customer document URL must be a verified HTTPS deployment.');
   const link=new URL('/customer-document',base);link.searchParams.set('id',doc.id);link.searchParams.set('share',createDocumentShareToken(doc.id));viewUrl=link.toString();
  }
  const {subject,text,html}=renderBillingEmail({kind:doc.kind,number:doc.number,title:doc.title,customer:client?.name||'',total,paid,deadline:date,address,photoCount:photos.length,viewUrl,hasLogo:Boolean(logo),estimateNotice:estimate?estimatePdfNotice:undefined});
  const raw=makeBillingMime({sender:businessEmail,recipient,subject,text,html,inlineLogo:logo,attachments:[{filename:pdf.filename,mimeType:'application/pdf',bytes:pdf.bytes},...photos]});
  let sent:Response;
  try{sent=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify({raw}),cache:'no-store'});}
  catch{return failure('Gmail did not confirm delivery. Check Sent mail before trying again.',502);}
  const sentData=await sent.json().catch(()=>({}));
  if(!sent.ok){
   if(sent.status===401||sent.status===403)return failure('Gmail sending access is not active. Reconnect business Gmail in HQ and approve sending.',409);
   return failure(`Gmail did not confirm delivery (${sent.status}). Check Sent mail before trying again.`,502);
  }
  if(typeof sentData.id!=='string')return failure('Gmail did not return a message ID. Check Sent mail before trying again.',502);
  let statusSaved=true;
  if(doc.status==='draft'){
   try{const {data:updated,error}=await db.from('documents').update({status:'sent'}).eq('id',doc.id).eq('organization_id',orgId).eq('status','draft').is('archived_at',null).select('id').maybeSingle();statusSaved=!error&&Boolean(updated);}
   catch{statusSaved=false;}
  }
  return NextResponse.json({sent:true,recipient,documentStatusSaved:statusSaved,messageId:sentData.id});
 }catch(error){
  if(error instanceof HqAuthFailure)return failure(error.message,error.status);
  return failure(error instanceof Error?error.message:'Unable to prepare this document. Check Sent mail before retrying.',400);
 }
}
