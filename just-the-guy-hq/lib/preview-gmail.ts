import {previewInvoicePaymentLink,type InvoicePaymentOption} from './invoice-payment-option.ts';
import {validBillingEmail} from './billing-delivery.ts';
import {makeBillingMime,type BillingAttachment} from './billing-mime.ts';
import {renderBillingEmail} from './billing-email-template.ts';
import {presentCustomerDocument,formatDocumentDate} from './customer-document.ts';
import {validateBillingDates} from './billing-money.ts';
import {specialOrderError,specialOrderFromDocument} from './special-order.ts';
import {defaultContract,prepareDemoSigningPacket} from './built-in-contract.ts';
import type {BillingPdfData} from './billing-pdf-render';
export const previewSender='justtheguyguttersandexterior@gmail.com';
export const previewScopes='openid email https://www.googleapis.com/auth/gmail.send';
export const isGoogleClientId=(v:string)=>/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(v.trim());
export const testNotice='TEST ONLY — This is a nonbinding sample from Just The Guy HQ. No payment or signature is requested.';
export async function verifyPreviewSender(token:string,request=fetch){
 const res=await request('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+token},cache:'no-store'});const identity=await res.json().catch(()=>({}));
 if(!res.ok||typeof identity.email!=='string'||identity.email.toLowerCase()!==previewSender||identity.email_verified!==true)throw Error('Choose the verified Just The Guy business Gmail account.');
}
export async function preparePreviewMime(data:BillingPdfData,recipient:string,photos:BillingAttachment[]=[],signing?:{origin:string;storage:Pick<Storage,'getItem'|'setItem'>;estimateId:string},payment?:{option:InvoicePaymentOption;origin:string}){
 if(!validBillingEmail(recipient))throw Error('Enter a valid recipient email.');
 const {doc,items,payments,client,property}=data;
 if(!doc.issue_date||!items.length||!doc.title.trim()||!client?.name.trim())throw Error('Complete the customer, date, service title and line items first.');
 const dateError=validateBillingDates(doc.issue_date,doc.kind==='invoice'?doc.due_date||'':doc.expiration_date||'');if(dateError)throw Error(dateError);
 if(doc.kind==='estimate'){const invalid=specialOrderError(specialOrderFromDocument(doc));if(invalid)throw Error(invalid);}
 const address=property?[property.address_line1,property.city,property.state,property.postal_code].filter(Boolean).join(', '):'';
 const scope=presentCustomerDocument({...doc,status:'sent',amount:doc.amount||0},items,payments.reduce((s,p)=>s+Number(p.amount),0),client.name,address);
 let logo:Uint8Array|undefined;
 try{const r=await fetch('/jtg-email-logo.png');if(r.ok)logo=new Uint8Array(await r.arrayBuffer());}catch{}
 const {renderBillingPdf}=await import('./billing-pdf-render.ts');
 const pdf=await renderBillingPdf(data,logo,true);
 const attachments:BillingAttachment[]=[{filename:pdf.filename,mimeType:'application/pdf',bytes:pdf.bytes},...photos];
 if(doc.kind==='estimate'){
  const contract=await renderBillingPdf({doc:{...doc,title:'Sample service agreement',contract_terms:defaultContract(scope),special_order:false},client,property,items:[],payments:[]},logo,true,true);
  attachments.push({filename:'TEST-Service-agreement.pdf',mimeType:'application/pdf',bytes:contract.bytes});
 }
 let viewUrl:string|undefined;
 if(doc.kind==='estimate'&&signing){
  const link=new URL('/customer-document',signing.origin);
  if(link.protocol!=='https:'||link.username||link.password)throw Error('Email signing previews need a secure HTTPS HQ preview.');
  const packet=prepareDemoSigningPacket(signing.storage,{id:signing.estimateId,number:doc.number,title:doc.title},scope,specialOrderFromDocument(doc),defaultContract(scope));
  link.searchParams.set('demo','estimate');link.searchParams.set('packet',packet);viewUrl=link.toString();
 }
 const paymentUrl=payment?previewInvoicePaymentLink(doc.kind,scope.balance,payment.option,payment.origin):undefined;
 const signingNote=viewUrl?'Open Review & Sign (Demo) using the same browser profile and HQ preview address you sent from. This is a browser-only signing test.':'';
 const email=renderBillingEmail({kind:doc.kind,number:doc.number,title:doc.title,customer:client.name,total:scope.total,paid:scope.paid,deadline:formatDocumentDate(scope.deadline),address,photoCount:photos.length,hasLogo:Boolean(logo),viewUrl:paymentUrl||viewUrl,viewLabel:paymentUrl?'Pay online with Square (Test)':viewUrl?'Review & Sign (Demo)':undefined,invoiceNotice:doc.kind==='invoice'?(paymentUrl?'Online payment is shown for testing only. Do not submit a real payment.':'Billing notice only. No online payment link is included.'):undefined});
 const html=email.html.replace(/(<body[^>]*>)/,'$1<div style="background:#fff4ce;color:#513e05;padding:16px;font-weight:bold;text-align:center">'+testNotice+(signingNote?'<br>'+signingNote:'')+'</div>');
 return makeBillingMime({sender:previewSender,recipient,subject:'[TEST — NOT FOR PAYMENT] '+email.subject,text:[testNotice,signingNote,email.text].filter(Boolean).join('\n\n'),html,inlineLogo:logo,attachments});
}
export class GmailPreviewError extends Error {
 readonly reconnect:boolean; constructor(message:string,reconnect=false){super(message);this.name='GmailPreviewError';this.reconnect=reconnect;}
}
export function explainGmailError(status:number, payload:unknown):GmailPreviewError{
 const err=(payload&&typeof payload==='object'&&(payload as {error?:unknown}).error)||{};
 const details=err as {errors?:Array<{reason?:string}>;details?:Array<{reason?:string;metadata?:{consumer?:string;service?:string}}>;status?:string};
 const reasons=[...(Array.isArray(details.errors)?details.errors:[]),...(Array.isArray(details.details)?details.details:[])].map(d=>d?.reason).filter(Boolean);
 const project=(Array.isArray(details.details)?details.details:[]).map(d=>typeof d?.metadata?.consumer==='string'?d.metadata.consumer.match(/^projects\/(\d+)$/)?.[1]:undefined).find(Boolean);
 const has=(...values:string[])=>values.some(v=>reasons.includes(v));
 if(has('SERVICE_DISABLED','accessNotConfigured','serviceDisabled'))return new GmailPreviewError('Gmail API is not enabled for the Google Cloud project linked to this Client ID'+(project?' (project number '+project+')':'')+'. Open Gmail API in that exact project, click Enable, wait a minute, and reconnect Gmail.',true);
 if(status===401||has('ACCESS_TOKEN_SCOPE_INSUFFICIENT','insufficientPermissions','authError','invalidCredentials'))return new GmailPreviewError('Google did not grant the Gmail send permission or the authorization expired. Click Reconnect business Gmail and explicitly approve sending email.',true);
 if(has('domainPolicy','ORG_RESTRICTION_VIOLATION'))return new GmailPreviewError('Google account policy is blocking Gmail access for this app. Check the account administrator or security settings.');
 if(status===429||has('rateLimitExceeded','userRateLimitExceeded','dailyLimitExceeded','quotaExceeded','RATE_LIMIT_EXCEEDED','QUOTA_EXCEEDED'))return new GmailPreviewError('Google has limited email sending for this account or project. Check Sent mail and try later.');
 if(status===403)return new GmailPreviewError('Gmail rejected the send request (403'+(reasons.length&&typeof reasons[0]==='string'&&/^[A-Za-z0-9_]{1,70}$/.test(reasons[0])?' / '+reasons[0]:'')+'). Check Sent mail, then reconnect Gmail. If it still fails, share this exact error.',true);
 if(status===400)return new GmailPreviewError('Gmail rejected the email content (400'+(reasons.includes('badRequest')?' / badRequest':'')+'). Review the recipient and attachments; no delivery was confirmed.');
 return new GmailPreviewError('Gmail did not confirm sending (HTTP '+status+'). Check Sent mail before retrying.');
}
export async function deliverPreviewMime(token:string,raw:string,request=fetch){
 let response:Response;
 try{response=await request('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({raw}),cache:'no-store'});}catch{throw Error('Gmail did not confirm sending. Check Sent mail before retrying.');}
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw explainGmailError(response.status,data);
 if(typeof data.id!=='string')throw Error('Gmail did not confirm sending. Check Sent mail before retrying.');
 return data.id as string;
}
