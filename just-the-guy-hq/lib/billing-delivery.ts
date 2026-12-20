import {estimatePdfDeliveryMode} from './estimate-pdf-delivery.ts';
export const validBillingEmail=(value:string)=>/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(value.trim())&&value.trim().length<=254;
export type BillingSendResult={recipient:string;documentStatusSaved?:boolean;simulated?:boolean;signingPacketId?:string};
export function recordDemoBillingSend(documentId:string,recipient:string,photoIds:string[]):BillingSendResult{
 if(!validBillingEmail(recipient))throw Error('Enter a valid recipient email.');
 // Preview is an isolated simulation. Never send a real message or change the document's live status.
 const key='jtg-demo-email-test';
 const history=JSON.parse(localStorage.getItem(key)||'[]');
 localStorage.setItem(key,JSON.stringify([...history.slice(-49),{documentId,recipient,photoCount:photoIds.length,createdAt:new Date().toISOString()}]));
 return {recipient,simulated:true};
}
export async function sendBillingRequest(accessToken:string,documentId:string,recipient:string,photoIds:string[]=[],estimatePdfOnly=false):Promise<BillingSendResult>{
 const res=await fetch('/api/billing/send',{method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify({documentId,expectedRecipient:recipient,photoIds,...(estimatePdfOnly?{deliveryMode:estimatePdfDeliveryMode}:{})})});
 const result=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(result.error||'No send confirmation. Check Sent mail before trying again.');
 if(result.sent!==true||typeof result.recipient!=='string')throw new Error('No send confirmation. Check Sent mail before trying again.');
 return {recipient:result.recipient,documentStatusSaved:result.documentStatusSaved!==false};
}
