import type { Document, Job, Store } from './data';

type JobReason = 'late_job'|'schedule_approved'|'prepare_invoice';
type DocumentReason = 'past_due'|'expired_estimate'|'draft_estimate'|'draft_invoice'|'awaiting_approval';
export type AttentionItem =
 | {key:string;category:'work';reason:JobReason;priority:number;record:Job;label:string;detail:string;date:string}
 | {key:string;category:'billing';reason:DocumentReason;priority:number;record:Document;label:string;detail:string;date:string};

const validDate=(date:string|null|undefined):date is string=>Boolean(date&&/^\d{4}-\d{2}-\d{2}$/.test(date));
export function attentionItems(store:Store, organizationId:string, today:string):AttentionItem[]{
 const items:AttentionItem[]=[];
 const jobs=store.jobs.filter(j=>j.organization_id===organizationId);
 const docs=store.documents.filter(d=>d.organization_id===organizationId);
 for(const j of jobs){
  if((j.status==='scheduled'||j.status==='in_progress')&&validDate(j.scheduled_date)&&j.scheduled_date<today)
   items.push({key:'job:'+j.id,category:'work',reason:'late_job',priority:0,record:j,label:'Past scheduled day',detail:'Review status or reschedule',date:j.scheduled_date});
  else if(j.status==='approved'&&!j.scheduled_date)
   items.push({key:'job:'+j.id,category:'work',reason:'schedule_approved',priority:2,record:j,label:'Approved · not scheduled',detail:'Choose a work date',date:j.created_at||''});
  else if(j.status==='complete'&&!docs.some(d=>d.kind==='invoice'&&d.job_id===j.id&&d.status!=='void'))
   items.push({key:'job:'+j.id,category:'work',reason:'prepare_invoice',priority:3,record:j,label:'Completed · no invoice',detail:'Review job and prepare billing',date:j.scheduled_date||j.created_at||''});
 }
 for(const d of docs){
  if(d.archived_at)continue;
  if(d.kind==='invoice'&&['sent','approved'].includes(d.status)&&validDate(d.due_date)&&d.due_date<today)
   items.push({key:'doc:'+d.id,category:'billing',reason:'past_due',priority:1,record:d,label:'Past invoice due date',detail:'Check recorded payments',date:d.due_date});
  else if(d.kind==='estimate'&&d.status==='sent'&&validDate(d.expiration_date)&&d.expiration_date<today)
   items.push({key:'doc:'+d.id,category:'billing',reason:'expired_estimate',priority:2,record:d,label:'Estimate past expiration',detail:'Review before contacting customer',date:d.expiration_date});
  else if(d.status==='draft')
   items.push({key:'doc:'+d.id,category:'billing',reason:d.kind==='estimate'?'draft_estimate':'draft_invoice',priority:4,record:d,label:d.kind==='estimate'?'Draft estimate':'Draft invoice',detail:'Review and send manually when ready',date:d.created_at||d.issue_date||''});
  else if(d.kind==='estimate'&&d.status==='sent')
   items.push({key:'doc:'+d.id,category:'billing',reason:'awaiting_approval',priority:5,record:d,label:'Awaiting estimate decision',detail:'Review customer response',date:d.issue_date||d.created_at||''});
 }
 return items.sort((a,b)=>a.priority-b.priority||a.date.localeCompare(b.date)||a.key.localeCompare(b.key));
}
