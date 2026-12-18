import type {Job, Store} from './data';

export const closedJob = (job:Job) => ['complete','invoiced','closed'].includes(job.status);
export const sortedJobs = (jobs:Job[]) => [...jobs].sort((a,b) =>
 (a.scheduled_date||'9999').localeCompare(b.scheduled_date||'9999') ||
 (a.scheduled_start||'99:99').localeCompare(b.scheduled_start||'99:99') ||
 a.title.localeCompare(b.title));

export function searchText(query:string, fields:(string|null|undefined)[]) {
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const haystack=fields.filter(Boolean).join(' ').toLowerCase();
 const phone=query.replace(/\D/g,'');
 return terms.every(term=>haystack.includes(term)) ||
  (/^[+\d\s().-]+$/.test(query.trim()) && !!phone &&
   fields.some(field=>field?.replace(/\D/g,'').includes(phone)));
}
export function jobMatches(job:Job,store:Store,query:string) {
 const client=store.clients.find(c=>c.id===job.client_id);
 const property=store.properties.find(p=>p.id===job.property_id);
 return searchText(query,[job.title,job.notes,job.status,job.scheduled_date,client?.name,client?.phone,
 property?.label,property?.address_line1,property?.city,property?.postal_code,
 ...store.contacts.filter(c=>c.client_id===job.client_id).flatMap(c=>[c.email,c.name,c.phone])]);
}
export function overlappingJobs(jobs:Job[], schedule:{id?:string;date?:string|null;start?:string|null;end?:string|null}) {
 if(!schedule.date||!schedule.start)return [];
 const minutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3,5));
 const start=minutes(schedule.start),end=schedule.end?minutes(schedule.end):Math.min(start+60,1440);
 return sortedJobs(jobs.filter(job=>{
   if(job.id===schedule.id||job.scheduled_date!==schedule.date||closedJob(job)||!job.scheduled_start)return false;
   const otherStart=minutes(job.scheduled_start),otherEnd=job.scheduled_end?minutes(job.scheduled_end):Math.min(otherStart+60,1440);
   return start<otherEnd&&otherStart<end;
 }));
}
export function deletionBlock(store:Store,table:keyof Store,id:string):string|null {
 if(table==='clients'&&[...store.contacts,...store.properties,...store.jobs,...store.documents].some(r=>r.client_id===id))
  return 'This customer has connected records. Keep the account so its job and billing history stays intact.';
 if(table==='properties'&&[...store.jobs,...store.documents].some(r=>r.property_id===id))
  return 'This property is linked to work or billing. Keep its address with those records.';
 if(table==='jobs'&&(store.jobs.some(j=>j.id===id&&j.source_estimate_id)||store.documents.some(r=>r.job_id===id)))
  return 'This job has a connected estimate or invoice. Keep the job with its billing history.';
 if(table==='contacts'&&store.documents.some(r=>r.recipient_contact_id===id))
  return 'This contact is connected to an estimate or invoice.';
 if(table==='documents'&&store.documents.some(r=>r.id===id&&r.status!=='draft'))
  return 'Only draft documents can be deleted.';
 return null;
}

export function shiftDate(value:string,days:number) {
 const d=new Date(value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);
}
export function matchingCustomers(store:Store,input:{name?:string;phone?:string;email?:string}) {
 const name=input.name?.trim().toLowerCase().replace(/\s+/g,' ')||'';
 const normalizePhone=(phone:string|undefined|null)=>{const digits=(phone||'').replace(/\D/g,'');return digits.length===11&&digits.startsWith('1')?digits.slice(1):digits};
 const phone=normalizePhone(input.phone),email=input.email?.trim().toLowerCase()||'';
 return store.clients.flatMap(client=>{
  const contacts=store.contacts.filter(c=>c.client_id===client.id);
  const reasons:string[]=[];
  if(name&&client.name.trim().toLowerCase().replace(/\s+/g,' ')===name)reasons.push('same name');
  if(phone.length>=7&&[client.phone,...contacts.map(c=>c.phone)].some(value=>normalizePhone(value)===phone))reasons.push('same phone');
  if(email&&contacts.some(c=>c.email?.trim().toLowerCase()===email))reasons.push('same email');
  return reasons.length?[{client,reasons}]:[];
 });
}
