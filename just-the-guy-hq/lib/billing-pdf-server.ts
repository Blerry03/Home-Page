import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {renderBillingPdf} from './billing-pdf-render';
export async function loadBillingDocument(db:SupabaseClient,id:string,organizationId?:string){
 const query=db.from('documents').select('*').eq('id',id);
 if(organizationId)query.eq('organization_id',organizationId);
 const {data:doc,error}=await query.maybeSingle();
 if(error||!doc)return null;
 const [items,payments,client,property]=await Promise.all([
  db.from('document_items').select('*').eq('document_id',id).eq('organization_id',doc.organization_id).order('created_at').order('id'),
  db.from('document_payments').select('amount').eq('document_id',id).eq('organization_id',doc.organization_id),
  db.from('clients').select('name').eq('id',doc.client_id).eq('organization_id',doc.organization_id).single(),
  doc.property_id?db.from('properties').select('address_line1,city,state,postal_code').eq('id',doc.property_id).eq('organization_id',doc.organization_id).eq('client_id',doc.client_id).single():null,
 ]);
 if(items.error||payments.error||client.error||property?.error)throw new Error('Unable to load the complete document.');
 return {doc,items:items.data||[],payments:payments.data||[],client:client.data,property:property?.data};
}
export async function makeBillingPdf(data:NonNullable<Awaited<ReturnType<typeof loadBillingDocument>>>){
 let logo:Buffer|undefined;try{logo=await readFile(path.join(process.cwd(),'public','jtg-email-logo.png'));}catch{}
 const pdf=await renderBillingPdf(data,logo);return {...pdf,bytes:Buffer.from(pdf.bytes)};
}
