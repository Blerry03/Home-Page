import type {Client,Contact,Store} from './data';
export const inquirySources=['website_relay','duda_contact','demo'] as const;
export type InquirySource=typeof inquirySources[number];
export type InquiryContact={firstName:string;lastName:string;email:string;phone:string;serviceAddress:string;message:string;submittedAt:string};
export type WebsiteInquiry={
 id:string;organization_id:string;source:InquirySource;external_id:string;first_name:string;last_name:string;
 email:string|null;phone:string|null;service_address?:string|null;message:string;provider_submitted_at:string;received_at:string;
 match_state:'unmatched'|'possible_match'|'ambiguous';suggested_client_id:string|null;linked_client_id:string|null;
 status:'new'|'reviewed'|'linked'|'closed';
};
export const normalizeInquiryPhone=(value:string|null|undefined)=>{const digits=(value||'').replace(/\D/g,'');return digits.length===11&&digits.startsWith('1')?digits.slice(1):digits;};
export const normalizeInquiryEmail=(value:string|null|undefined)=>(value||'').trim().toLowerCase();
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const badControl=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
export function validateInquiryContact(input:Partial<InquiryContact>):InquiryContact{
 const firstName=String(input.firstName||'').trim(),lastName=String(input.lastName||'').trim();
 const email=normalizeInquiryEmail(input.email),phone=String(input.phone||'').trim(),serviceAddress=String(input.serviceAddress||'').trim(),message=String(input.message||'').trim(),submittedAt=String(input.submittedAt||'').trim();
 if(!firstName||firstName.length>100||lastName.length>100)throw Error('Enter a valid full name.');
 if(!email||email.length>320||!emailPattern.test(email))throw Error('Enter a valid email address.');
 const digits=normalizeInquiryPhone(phone);
 if(!phone||phone.length>50||digits.length<7||digits.length>15||!/^\+?[\d\s().-]+$/.test(phone))throw Error('Enter a valid phone number.');
 if(!serviceAddress||serviceAddress.length>300)throw Error('Enter a service address (up to 300 characters).');
 if(!message||message.length>5000)throw Error('Enter a description of the work (up to 5,000 characters).');
 if(!submittedAt||submittedAt.length>100)throw Error('A submission timestamp is required.');
 if([firstName,lastName,email,phone,serviceAddress,message,submittedAt].some(s=>badControl.test(s)))throw Error('Invalid characters in submission.');
 return {firstName,lastName,email,phone,serviceAddress,message,submittedAt};
}
export function inquiryMatch(store:Store,input:{email?:string|null;phone?:string|null}){
 const email=normalizeInquiryEmail(input.email),phone=normalizeInquiryPhone(input.phone);
 return store.clients.filter(client=>{
  const contacts=store.contacts.filter(c=>c.client_id===client.id);
  return (!!email&&contacts.some(c=>normalizeInquiryEmail(c.email)===email))||
   (phone.length>=7&&[client.phone,...contacts.map(c=>c.phone)].some(value=>normalizeInquiryPhone(value)===phone));
 });
}
export function makeDemoInquiry(store:Store,contact:InquiryContact,externalId:string,existing:WebsiteInquiry[],organizationId='demo'){
 const data=validateInquiryContact(contact);
 const prior=existing.find(i=>i.source==='demo'&&i.external_id===externalId);
 if(prior){
  if([prior.first_name,prior.last_name,prior.email||'',prior.phone||'',prior.service_address||'',prior.message,prior.provider_submitted_at].join('\u0000')!==[data.firstName,data.lastName,data.email,data.phone,data.serviceAddress,data.message,data.submittedAt].join('\u0000'))throw Error('This submission ID has already been used for different data.');
  return {inquiry:prior,duplicate:true};
 }
 const matches=inquiryMatch(store,data);
 const inquiry:WebsiteInquiry={id:crypto.randomUUID(),organization_id:organizationId,source:'demo',external_id:externalId,first_name:data.firstName,last_name:data.lastName,email:data.email||null,phone:data.phone||null,service_address:data.serviceAddress,message:data.message,provider_submitted_at:data.submittedAt,received_at:new Date().toISOString(),match_state:matches.length===1?'possible_match':matches.length>1?'ambiguous':'unmatched',suggested_client_id:matches.length===1?matches[0].id:null,linked_client_id:null,status:'new'};
 return {inquiry,duplicate:false};
}
export function demoCustomerForInquiry(store:Store,inquiry:WebsiteInquiry){
 if(inquiryMatch(store,inquiry).length)throw Error('A matching contact already exists. Review and link that customer instead.');
 const name=[inquiry.first_name,inquiry.last_name].filter(Boolean).join(' '),id=crypto.randomUUID();
 const customer:Client={id,organization_id:inquiry.organization_id,name,type:'residential',phone:inquiry.phone,notes:null};
 const contact:Contact={id:crypto.randomUUID(),organization_id:inquiry.organization_id,client_id:id,name,email:inquiry.email,phone:inquiry.phone,role:'primary'};
 return {clientId:id,customer,contact};
}
export function inquiryStorageKey(org:string){return 'jtg-website-inquiries-v1:'+org;}
