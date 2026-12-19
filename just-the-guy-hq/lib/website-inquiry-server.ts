import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {validateInquiryContact,type InquiryContact} from './website-inquiries.ts';
export type ProviderInquiry={source:'website_relay'|'duda_contact';externalId:string;contact:InquiryContact};
export const MAX_INQUIRY_BYTES=32768;
const string=(value:unknown)=>typeof value==='string'?value:'';
function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Expected a JSON object.');return value as Record<string,unknown>;}
export function mapRelayPayload(body:unknown):ProviderInquiry{
 const data=object(body);
 const externalId=string(data.external_id).trim();
 if(!externalId||externalId.length>160||!/^[a-zA-Z0-9._:@-]+$/.test(externalId))throw Error('A valid provider submission ID is required.');
 const contact=validateInquiryContact({firstName:string(data.first_name),lastName:string(data.last_name),email:string(data.email),phone:string(data.phone),serviceAddress:string(data.service_address),message:string(data.description)||string(data.message),submittedAt:string(data.submitted_at)});
 return {source:'website_relay',externalId,contact};
}
export function mapDudaPayload(body:unknown,expectedTitle:string):ProviderInquiry{
 const data=object(body);
 if(!expectedTitle||string(data['Form Title']).trim()!==expectedTitle.trim())throw Error('Unknown form.');
 const combined=string(data.Name).trim().split(/\s+/),firstName=string(data['First Name'])||combined.shift()||'',lastName=string(data['Last Name'])||combined.join(' ');
 const contact=validateInquiryContact({firstName,lastName,email:string(data.Email),phone:string(data.Phone),serviceAddress:string(data['Service Address']),message:string(data['Description of Work'])||string(data.Message),submittedAt:string(data['Submission Date'])});
 // Duda's documented contact form payload has no immutable provider event ID.
 // Stable payload digest covers timestamp, form and normalized contact fields;
 // exact duplicate callbacks are no-ops, distinct messages remain separate.
 const externalId='sha256:'+createHash('sha256').update(JSON.stringify([expectedTitle.trim(),contact.firstName,contact.lastName,contact.email,contact.phone,contact.serviceAddress,contact.message,contact.submittedAt])).digest('hex');
 return {source:'duda_contact',externalId,contact};
}
export function validRelaySignature(body:Uint8Array,ts:string,signature:string,secret:string,now=Date.now()){
 if(secret.length<32||!/^[0-9]{10}$/.test(ts)||!/^[a-fA-F0-9]{64}$/.test(signature)||Math.abs(now-Number(ts)*1000)>5*60*1000)return false;
 const expected=createHmac('sha256',secret).update(ts+'.').update(body).digest(),given=Buffer.from(signature,'hex');
 return given.length===expected.length&&timingSafeEqual(given,expected);
}
export function validDudaToken(token:string,secret:string){
 if(!/^[A-Za-z0-9_-]{43,128}$/.test(secret)||token.length!==secret.length)return false;
 const a=Buffer.from(token),b=Buffer.from(secret);return a.length===b.length&&timingSafeEqual(a,b);
}
export async function readInquiryJson(request:Request){
 if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw Error('Expected JSON.');
 const declared=request.headers.get('content-length');
 if(declared&&(!/^\d+$/.test(declared)||Number(declared)>MAX_INQUIRY_BYTES))throw Error('Submission is too large.');
 const reader=request.body?.getReader();
 if(!reader)throw Error('No submission data.');
 const chunks:Uint8Array[]=[];let length=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;if(!value)continue;length+=value.byteLength;if(length>MAX_INQUIRY_BYTES){await reader.cancel();throw Error('Submission is too large.');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const body=Buffer.concat(chunks,length);
 let data:unknown;
 try{data=JSON.parse(body.toString('utf8'));}catch{throw Error('Invalid JSON.');}
 return {body,data};
}
