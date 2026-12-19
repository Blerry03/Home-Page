import type {Client, Document, Job, Store} from './data';

export type TrashTable = 'clients' | 'jobs' | 'documents';
export type TrashRecord = Client | Job | Document;
export type TrashEntry = {table:TrashTable;record:TrashRecord};
export const trashTables = ['clients','jobs','documents'] as const;
export const isTrashTable = (table:keyof Store):table is TrashTable => trashTables.some(t=>t===table);
export function liveRecords(store:Store):Store {
 return {...store,clients:store.clients.filter(r=>!r.archived_at),jobs:store.jobs.filter(r=>!r.archived_at),documents:store.documents.filter(r=>!r.archived_at)};
}
export function trashedRecords(store:Store,organizationId:string):TrashEntry[] {
 return trashTables.flatMap(table=>(store[table] as TrashRecord[]).filter(record=>record.organization_id===organizationId&&record.archived_at).map(record=>({table,record}))).sort((a,b)=>b.record.archived_at!.localeCompare(a.record.archived_at!)||a.record.id.localeCompare(b.record.id));
}
export function trashKind(record:TrashRecord) {
 return 'kind' in record?record.kind:'scheduled_date' in record?'job':'customer';
}
export function trashLabel(record:TrashRecord) {
 return 'number' in record?record.number+' · '+record.title:'title' in record?record.title:record.name;
}
export function setRecordArchived(store:Store,entry:TrashEntry,archivedAt:string|null):Store {
 const {table,record}=entry;
 return {...store,[table]:(store[table] as TrashRecord[]).map(row=>row.id===record.id&&row.organization_id===record.organization_id&&(row.archived_at??null)===(record.archived_at??null)?{...row,archived_at:archivedAt}:row)};
}
export function deleteSummary(record:TrashRecord) {
 if('kind' in record) {
  if(record.kind==='invoice')return 'Payments and line items are kept. This does not void the invoice or cancel a Square payment link.';
  return 'Pricing, signatures and linked jobs or invoices are kept. This does not recall anything already emailed.';
 }
 if('scheduled_date' in record)return 'The job leaves the HQ schedule. Attached files, checklists and billing records are kept. If already on Google Calendar, remove it there separately.';
 return 'This removes only the customer from the active customer list. Their jobs, invoices, estimates, properties and conversations are kept.';
}
