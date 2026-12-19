import {validBillingEmail} from './billing-delivery.ts';
import {makeBillingMime,type BillingAttachment} from './billing-mime.ts';
import {renderBillingEmail} from './billing-email-template.ts';
import {presentCustomerDocument,formatDocumentDate} from './customer-document.ts';
import {validateBillingDates} from './billing-money.ts';
import {specialOrderError,specialOrderFromDocument} from './special-order.ts';
import {defaultContract} from './built-in-contract.ts';
import type {BillingPdfData} from './billing-pdf-render';
export const previewSender='justtheguyguttersandexterior@gmail.com';
export const previewScopes='openid email https://www.googleapis.com/auth/gmail.send';
export const isGoogleClientId=(v:string)=>/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(v.trim());
export const testNotice='TEST ONLY — This is a nonbinding sample from Just The Guy HQ. No payment or signature is requested.';
export async function verifyPreviewSender(token:string,request=fetch){
 const res=await request('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+token},cache:'no-store'});const identity=await res.json().catch(()=>({}));
 if(!res.ok||typeof identity.email!=='string'||identity.email.toLowerCase()!==previewSender||identity.email_verified!==true)throw Error('Choose the verified Just The Guy business Gmail account.');
}
export async function preparePreviewMime(data:BillingPdfData,recipient:string,photos:BillingAttachment[]=[]){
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
 const email=renderBillingEmail({kind:doc.kind,number:doc.number,title:doc.title,customer:client.name,total:scope.total,paid:scope.paid,deadline:formatDocumentDate(scope.deadline),address,photoCount:photos.length,hasLogo:Boolean(logo)});
 const html=email.html.replace(/(<body[^>]*>)/,'$1<div style="background:#fff4ce;color:#513e05;padding:16px;font-weight:bold;text-align:center">'+testNotice+'</div>');
 return makeBillingMime({sender:previewSender,recipient,subject:'[TEST — NOT FOR PAYMENT] '+email.subject,text:testNotice+'\n\n'+email.text,html,inlineLogo:logo,attachments});
}
export async function deliverPreviewMime(token:string,raw:string,request=fetch){
 let response:Response;
 try{response=await request('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({raw}),cache:'no-store'});}catch{throw Error('Gmail did not confirm sending. Check Sent mail before retrying.');}
 const data=await response.json().catch(()=>({}));
 if(response.status===401||response.status===403)throw Error('Gmail permission expired or was not granted. Reconnect Gmail and check Sent mail before retrying.');
 if(!response.ok||typeof data.id!=='string')throw Error('Gmail did not confirm sending. Check Sent mail before retrying.');
 return data.id as string;
}
