'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { LayoutDashboard, Users, BriefcaseBusiness, Plus, Search, ArrowLeft, MapPin, Mail, Phone, CalendarDays, X, Trash2, Pencil, LogOut, Menu, CheckCircle2, Building2, ChevronRight, FileText, Receipt, Package, Clock3, UserPlus, ChevronLeft, MoreHorizontal, RefreshCw, Link2, CalendarPlus2, Inbox, MessageSquare } from 'lucide-react';
import { Client, Contact, Property, Job, Document, Store, emptyStore, demoStore } from '../lib/data';
import Operations from './operations';
import FieldTools from './field-tools';
import BillingStudio from './billing-studio';
import NewDocumentEditor, {type NewDocumentDraft,type DraftItem} from './new-document-editor';
import EmployeeHours from './employee-hours';
import GlobalSearch from './global-search';
import ActionCenter from './action-center';
import SigningAlerts,{useSigningAlerts} from './signing-alerts';
import {Bell,FileSignature} from 'lucide-react';
import Signatures from './signatures';
import SigningTestOffice from './signing-test-office';
import JobChecklist from './job-checklist';
import PropertyPhotos from './property-photos';
import CustomerMessaging from './customer-messaging';
import WebsiteInquiries from './website-inquiries';
import {RequiredMark,OptionalMark} from './billing-field-marker';
import {type BillingSendResult,recordDemoBillingSend,sendBillingRequest} from '../lib/billing-delivery';
import {presentCustomerDocument,type CustomerDocument} from '../lib/customer-document';
import {prepareDemoSigningPacket} from '../lib/built-in-contract';
import {specialOrderFromDocument,type SpecialOrderDraft} from '../lib/special-order';
import JobFiles from './job-files';
import CustomerSearch from './crm-customer-search';
import {initialProperty,initialPropertyError} from '../lib/crm-intake';
import {useWorkspaceSync} from './use-workspace-sync';
import {sharedCoreTables,originalScalarFields} from '../lib/workspace-sync';
import {liveRecords,trashedRecords,setRecordArchived,isTrashTable,trashKind,trashLabel,type TrashEntry,type TrashRecord} from '../lib/record-trash';
import {DeletedRecords,DeleteRecordDialog} from './record-trash';
import {closedJob,sortedJobs,jobMatches,overlappingJobs,deletionBlock,shiftDate,matchingCustomers} from '../lib/dispatch';

type TableName = keyof Store;
type HQView='dashboard'|'clients'|'calendar'|'more'|'jobs'|'estimates'|'invoices'|'materials'|'hours'|'measurements'|'suppliers'|'payroll'|'reports'|'jobmap'|'inquiries'|'messages'|'notifications'|'signatures'|'deleted';
type ModalName = 'client'|'contact'|'property'|'job'|'document'|null;
type AnyRecord = Client|Contact|Property|Job|Document;
// Capture the intent before Supabase consumes the callback URL fragment.
let recoveryFragment=typeof window==='undefined'?null:new URLSearchParams(window.location.hash.slice(1));
const isRecoveryCallback=recoveryFragment?.get('type')==='recovery'||recoveryFragment?.get('error_code')==='otp_expired';
const recoveryHasTokens=Boolean(recoveryFragment?.get('access_token')&&recoveryFragment?.get('refresh_token'));
recoveryFragment=null;
const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const supabase: SupabaseClient|null = configured ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!) : null;
const uid = () => crypto.randomUUID();
const statuses = ['lead','estimate','approved','scheduled','in_progress','complete','invoiced','closed'] as const;
const pretty = (s:string) => s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());

export default function Page(){
 const [allRecords,setStore] = useState<Store>(emptyStore());
 const store=useMemo(()=>liveRecords(allRecords),[allRecords]);
 // Existing work and billing keep their customer names even when the CRM entry is deleted.
 const linkedStore=useMemo(()=>({...store,clients:allRecords.clients}),[store,allRecords.clients]);
 const [pendingDelete,setPendingDelete]=useState<TrashEntry|null>(null);
 const [trashBusy,setTrashBusy]=useState(false);
 const [trashError,setTrashError]=useState('');
 const trashLock=useRef(false);
 const [ready,setReady] = useState(false);
 const [userId,setUserId] = useState<string|null>(null);
 const [orgId,setOrgId] = useState<string|null>(configured?null:'demo');
 const {count:unreadSigning}=useSigningAlerts(orgId==='demo');
 const [authEmail,setAuthEmail] = useState(''); const [authPassword,setAuthPassword] = useState('');
 const [authMode,setAuthMode] = useState<'signin'|'signup'|'reset'>('signin');
 const [recovery,setRecovery] = useState<'none'|'checking'|'ready'|'invalid'>('none');
 const recoveryStarted=useRef(false);
 const [newPassword,setNewPassword]=useState('');
 const [confirmPassword,setConfirmPassword]=useState('');
 const [view,setView] = useState<HQView>('dashboard');
 const [documentInEditor,setDocumentInEditor] = useState<string|null>(null);
 const [creatingDocument,setCreatingDocument] = useState<{kind:'estimate'|'invoice';clientId:string;propertyId:string;jobId:string}|null>(null);
 const [calendarView,setCalendarView] = useState<'month'|'week'|'day'>('month');
 const [calendarMonth,setCalendarMonth] = useState(()=>localToday().slice(0,7));
 const [calendarDay,setCalendarDay] = useState(()=>localToday());
 const [googleConnected,setGoogleConnected] = useState(false);
 const [gmailConnected,setGmailConnected] = useState<boolean|null>(null);
 const gmailConnectLock=useRef(false);
 const [googleBusy,setGoogleBusy] = useState(false);
 const [measurementJob,setMeasurementJob] = useState('');
 const [selectedProperty,setSelectedProperty] = useState<string|null>(null);
 const [selectedClient,setSelectedClient] = useState<string|null>(null);
 const [messageClientId,setMessageClientId]=useState<string|undefined>();
 const [jobFilter,setJobFilter]=useState('open');
 const [jobQuery,setJobQuery]=useState('');
 const [search,setSearch] = useState(''); const [modal,setModal] = useState<ModalName>(null);
 const [editing,setEditing] = useState<AnyRecord|null>(null);
 const [form,setForm] = useState<Record<string,string>>({}); const [busy,setBusy] = useState(false);
 const [statusBusy,setStatusBusy]=useState<string|null>(null);
 const [error,setError] = useState(''); const [notice,setNotice] = useState(''); const [sidebar,setSidebar] = useState(false);
 const refreshGeneration=useRef(0);
 const demoNewEstimate=useRef<{doc:Document;scope:CustomerDocument;special:SpecialOrderDraft}|null>(null);
 const refresh=useCallback(async (organizationId:string)=>{
  if(!supabase)return false;
  const generation=++refreshGeneration.current;
  const loadTable=async(table:TableName)=>{
   const pageSize=500;const rows:AnyRecord[]=[];
   for(let offset=0;;offset+=pageSize){
    const {data,error}=await supabase!.from(table).select('*').eq('organization_id',organizationId).order('created_at',{ascending:false}).order('id',{ascending:true}).range(offset,offset+pageSize-1);
    if(error)throw error;
    rows.push(...(data as AnyRecord[]));
    if(data.length<pageSize)return rows;
   }
  };
  try{
   const [clients,contacts,properties,jobs,documents]=await Promise.all(sharedCoreTables.map(loadTable));
   if(generation===refreshGeneration.current)setStore({clients:clients as Client[],contacts:contacts as Contact[],properties:properties as Property[],jobs:jobs as Job[],documents:documents as Document[]});
   return generation===refreshGeneration.current;
  }catch(e){if(generation===refreshGeneration.current)setError(e&&typeof e==='object'&&'message' in e?String(e.message):'Could not refresh workspace records.');return false;}

 },[]);
 const workspaceSync=useWorkspaceSync({db:supabase,org:orgId,user:userId,paused:Boolean(pendingDelete||trashBusy||modal||busy||statusBusy||creatingDocument||documentInEditor),refresh});
 useEffect(()=>{
  if(!supabase){try{const saved=localStorage.getItem('jtg-hq-demo-v1');setStore(saved?{...emptyStore(),...JSON.parse(saved),documents:JSON.parse(saved).documents||[]}:demoStore());}catch{setStore(demoStore());} setReady(true);return;}
  let active=true;
  if(isRecoveryCallback)setRecovery('checking');
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   if(event==='PASSWORD_RECOVERY'&&session){recoveryStarted.current=true;setRecovery('ready');setUserId(null);setReady(true);return;}
   if(isRecoveryCallback||recoveryStarted.current)return;
   setUserId(session?.user.id||null);if(!session){refreshGeneration.current++;setOrgId(null);setStore(emptyStore());}
  });
  const load=async()=>{
   const initialized=isRecoveryCallback?await supabase!.auth.initialize():null;
   const {data:{session},error:sessionError}=await supabase!.auth.getSession();
   if(!active)return;
   if(isRecoveryCallback){
    // Initialization validates the recovery session with Supabase. A pre-existing
    // session on its own or an expired/invalid link cannot open this form.
    if(recoveryHasTokens&&session&&!initialized?.error&&!sessionError){
     recoveryStarted.current=true;setRecovery('ready');
    }else setRecovery('invalid');
   }else if(!recoveryStarted.current)setUserId(session?.user.id||null);
   setReady(true);
  };
  void load();
  const timer=isRecoveryCallback?window.setTimeout(()=>setRecovery(r=>r==='checking'?'invalid':r),5000):null;
  return()=>{active=false;subscription.unsubscribe();if(timer!==null)window.clearTimeout(timer)};
 },[]);
 useEffect(()=>{
  if(!supabase||!userId)return;
  let cancelled=false;
  refreshGeneration.current++;setOrgId(null);setStore(emptyStore());
  (async()=>{
   const {data,error:lookupError}=await supabase!.from('organizations').select('id,owner_id');
   if(cancelled)return;
   if(lookupError){setError(lookupError.message);return;}
   // RLS exposes the owned workspace and at most one explicitly shared workspace.
   const organization=data.find(row=>row.owner_id!==userId) ?? data.find(row=>row.owner_id===userId);
   setOrgId(organization?.id ?? null);
   if(organization)await refresh(organization.id);
  })();
  return()=>{cancelled=true;};
 },[userId,refresh]);
 useEffect(()=>{if(!configured&&ready)localStorage.setItem('jtg-hq-demo-v1',JSON.stringify(allRecords));},[allRecords,ready]);
 useEffect(()=>{
  if(!ready||typeof window==='undefined')return;
  const params=new URLSearchParams(window.location.search);
  if(params.get('password')==='updated'){setNotice('Your HQ password is set. Sign in with the business email and your new password.');window.history.replaceState({},'',window.location.pathname);}
  if(params.has('google')){setNotice('Google Calendar is connected. Open Calendar and click Sync jobs to Google.');setView('calendar');}
  if(params.has('google_error')){setError('Google Calendar connection failed: '+params.get('google_error'));setView('calendar');}
  const gmail=params.get('business_gmail');
  if(gmail==='connected'){setNotice('Business Gmail connected. You can now send invoices from phones and computers signed in to this HQ workspace.');setView('invoices');}
  if(gmail==='failed'||gmail==='cancelled'){setError(gmail==='cancelled'?'Google approval was cancelled. No new Gmail connection was saved.':'Business Gmail was not connected. Retry with the business Gmail account and approve sending.');setView('invoices');}
  if(params.has('google')||params.has('google_error')||gmail)window.history.replaceState({},'',window.location.pathname);
 },[ready]);
 const activeProperty=store.properties.find(p=>p.id===selectedProperty);
 const selected=store.clients.find(x=>x.id===selectedClient);
 const searchTerms=search.toLowerCase().trim().split(/\s+/).filter(Boolean);
 const phoneQuery=/^[+\d\s().-]+$/.test(search.trim())?search.replace(/\D/g,''):'';
 const matching=store.clients.filter(client=>{
  if(!searchTerms.length)return true;
  const contacts=store.contacts.filter(contact=>contact.client_id===client.id);
  const properties=store.properties.filter(property=>property.client_id===client.id);
  const fields=[
   client.name,client.phone,
   ...contacts.flatMap(contact=>[contact.name,contact.email,contact.phone]),
   ...properties.flatMap(property=>[property.address_line1,property.city,property.state,property.postal_code]),
  ].filter(Boolean).join(' ').toLowerCase();
  return searchTerms.every(term=>fields.includes(term)) ||
   (phoneQuery.length>0 && [client.phone,...contacts.map(contact=>contact.phone)]
    .some(phone=>phone?.replace(/\D/g,'').includes(phoneQuery)));
 });
 const todayJobs=useMemo(()=>sortedJobs(store.jobs.filter(j=>j.scheduled_date===localToday())),[store.jobs]);
 const filteredJobs=useMemo(()=>sortedJobs(store.jobs.filter(j=>jobMatches(j,linkedStore,jobQuery)&&(jobFilter==='all'||(jobFilter==='open'?!closedJob(j):jobFilter==='done'?closedJob(j):j.status===jobFilter)))),[linkedStore,jobFilter,jobQuery]);
 const potentialCustomers=modal==='client'&&!editing?matchingCustomers(store,{name:form.name,phone:form.phone,email:form.contact_email}):modal==='job'&&form.new_customer?matchingCustomers(store,{name:form.customer_name,phone:form.customer_phone}):[];
 function useExistingCustomer(id:string){
  if(modal==='job'){const existingProperties=store.properties.filter(p=>p.client_id===id);setForm(f=>({...f,new_customer:'',client_id:id,property_id:existingProperties.length===1?existingProperties[0].id:existingProperties.length?'':'new'}));}
  else{setModal(null);navigate('clients');setSelectedClient(id);}
 }
 const conflicts=modal==='job'?overlappingJobs(store.jobs,{id:editing?.id,date:form.scheduled_date,start:form.scheduled_start,end:form.scheduled_end}):[];
 const dashboard=useMemo(()=>({clients:store.clients.length,jobs:store.jobs.filter(j=>!['closed','complete'].includes(j.status)).length,scheduled:store.jobs.filter(j=>j.status==='scheduled').length,properties:store.properties.length}),[store]);
 function openForm(type:ModalName, record?:AnyRecord, clientId?:string){if(!type)return;setModal(type);setEditing(record||null);setError('');setForm(record?Object.fromEntries(Object.entries(record).map(([k,v])=>[k,String(v??'')])):{client_id:clientId||selectedClient||'',type:'residential',role:'primary',state:'MI',status:'lead',kind:'estimate',number:'',title:'',amount:'0',recipient_email:'',scheduled_date:''});}
 async function saveForm(e:React.FormEvent){e.preventDefault();if(!modal||!orgId||busy)return;if(potentialCustomers.length&&!window.confirm('A matching customer already exists. Create a separate customer record anyway?'))return;setBusy(true);setError('');const table=({client:'clients',contact:'contacts',property:'properties',job:'jobs',document:'documents'} as const)[modal];
  const columns=({client:['name','type','phone','notes'],contact:['client_id','name','role','email','phone'],property:['client_id','label','address_line1','city','state','postal_code','notes'],job:['client_id','property_id','title','status','scheduled_date','scheduled_start','scheduled_end','lead_source','contact_method','salesperson','subcontractor','subcontract_direction','notes'],document:['client_id','property_id','job_id','kind','number','title','amount','status','recipient_contact_id','recipient_email','notes']} as const)[modal];
  const data:Record<string,unknown>={organization_id:orgId};for(const col of columns){const v=form[col]||'';data[col]=v.trim()||null;}if(modal==='document'){data.recipient_email=form.recipient_email?.trim()||'';data.amount=Number(form.amount||0);if(!Number.isFinite(data.amount as number)||(data.amount as number)<0){setBusy(false);setError('Enter a valid amount.');return;} if(!data.status)data.status='draft'; if(!data.kind)data.kind='estimate'; if(!data.recipient_email){setBusy(false);setError('Enter a recipient email.');return;} }if(modal==='client'&&!data.type)data.type='residential';if(modal==='contact'&&!data.role)data.role='other';if(modal==='job'&&!data.status)data.status='lead';if(modal==='job'&&data.scheduled_end&&!data.scheduled_start){setBusy(false);setError('Set a start time before an end time.');return;}if(modal==='job'&&data.scheduled_start&&!data.scheduled_date){setBusy(false);setError('Choose a date when adding a time.');return;}if(modal==='job'&&data.scheduled_end&&String(data.scheduled_end)<=String(data.scheduled_start)){setBusy(false);setError('End time must be later than the start time.');return;}if(modal==='property'){if(!data.state)data.state='MI';if(!data.postal_code)data.postal_code='';}
  if(modal==='job'&&editing&&'scheduled_date' in editing&&editing.source_estimate_id&&(editing.client_id!==data.client_id||editing.property_id!==data.property_id)){setError('An estimate-linked work order must keep the original customer and property.');setBusy(false);return;}
  if(modal==='document'&&editing&&'kind' in editing&&editing.source_estimate_id&&(editing.client_id!==data.client_id||editing.property_id!==data.property_id||editing.job_id!==data.job_id)){setError('An estimate-linked invoice must keep the original customer, property and job.');setBusy(false);return;}
  if((modal==='client'||modal==='contact')&&!data.name || modal==='property'&&!data.label || modal==='job'&&!data.title || modal==='document'&&(!data.title||!data.number||!data.client_id)){setBusy(false);setError('Please fill in the required name or title.');return;}
  const firstProperty=modal==='client'&&!editing?initialProperty(form):null;
  const addressError=modal==='client'&&!editing?initialPropertyError(form):null;
  if(addressError){setBusy(false);setError(addressError);return;}
  if((modal==='job'&&!form.new_customer||modal==='property'||modal==='contact')&&!store.clients.some(c=>c.id===form.client_id)&&!(modal==='job'&&editing&&'client_id' in editing&&editing.client_id===form.client_id)){setBusy(false);setError('Choose an existing customer from the search results.');return;}
  if(modal==='job'&&data.property_id&&data.property_id!=='new'&&!store.properties.some(p=>p.id===data.property_id&&p.client_id===data.client_id)){setBusy(false);setError('Select a property belonging to this customer.');return;}

  if(modal==='job'&&form.calendar_intake&&(form.new_customer||form.property_id==='new')){
   const name=form.customer_name?.trim(), phone=form.customer_phone?.trim();
   const street=form.service_street?.trim(), city=form.service_city?.trim();
   const zip=form.service_zip?.trim()||'';
   const date=form.scheduled_date;
   const existingClient=form.new_customer?'':form.client_id;
   if((form.new_customer?(!name||!phone):!existingClient)||!street||!city||!date){
    setError('Complete the customer, service address, and appointment details.');
    setBusy(false);
    return;
   }
   try {
    if(supabase){
     const {error:saveError}=await supabase.rpc('hq_create_calendar_intake',{
      org:orgId,customer_name:name||null,customer_phone:phone||null,street,service_city:city,service_zip:zip,
      appointment:{...data,client_id:existingClient||null,property_id:null},
     });
     if(saveError)throw saveError;
     await refresh(orgId);
    }else{
     const clientId=existingClient||uid(), propertyId=uid();
     const client:Client={id:clientId,organization_id:orgId,name:name||'',phone:phone||null,type:'residential',notes:null};
     const property:Property={id:propertyId,organization_id:orgId,client_id:clientId,label:'Service property',address_line1:street,city,state:'MI',postal_code:zip,notes:null};
     const job={...data,id:uid(),client_id:clientId,property_id:propertyId} as Job;
     setStore(prev=>({...prev,clients:existingClient?prev.clients:[...prev.clients,client],properties:[...prev.properties,property],jobs:[...prev.jobs,job]}));
    }
    setCalendarDay(date);
    setCalendarMonth(date.slice(0,7));
    setModal(null);
    setNotice(existingClient?'Service address and appointment saved.':'Customer, property, and appointment saved.');
   }catch(saveError){
    setError(saveError && typeof saveError==='object' && 'message' in saveError
      ?String(saveError.message):'Could not save the appointment. Try again.');
   }finally{
    setBusy(false);
   }
   return;
  }
  if(!configured){const id=editing?.id||uid();setStore(prev=>{
   const next={...prev,[table]:editing?(prev[table] as AnyRecord[]).map(x=>x.id===id?{...x,...data}:x):[...prev[table],{id,...data,created_at:new Date().toISOString()}]} as Store;
   if(modal==='client'&&!editing&&form.contact_email?.trim())next.contacts=[...next.contacts,{id:uid(),organization_id:orgId,client_id:id,name:form.contact_name?.trim()||String(data.name),email:form.contact_email.trim(),phone:form.phone?.trim()||null,role:'primary'}];
   if(modal==='client'&&!editing&&firstProperty)next.properties=[...next.properties,{id:uid(),organization_id:orgId,client_id:id,...firstProperty}];
   return next;
  });setModal(null);setBusy(false);if(modal==='client'&&!editing){if(view==='messages'){navigate('messages');setMessageClientId(id);}else{navigate('clients');setSelectedClient(id);}}if(modal==='document'){setDocumentInEditor(id);setView(form.kind==='invoice'?'invoices':'estimates');setSelectedClient(null);}setNotice('Saved in this browser (demo mode).');return;}
  if(modal==='document'&&editing)delete data.amount;
  let update=editing?supabase!.from(table).update(data).eq('organization_id',orgId).eq('id',editing.id):null;
  if(update&&isTrashTable(table))update=update.is('archived_at',null);
  if(update&&editing)for(const [field,old] of originalScalarFields(editing as unknown as Record<string,unknown>,data))update=old===null?update.is(field,null):update.eq(field,old);
  const result=update?await update.select('id').maybeSingle():await supabase!.from(table).insert(data).select('id').single();
  if(result.error||!result.data){setError(result.error?.message||'Someone changed this record while you were editing. Nothing was overwritten. Copy your changes before closing, then reopen the record to review the latest version.');if(editing)await refresh(orgId);}else{const savedId=editing?.id || (result.data as {id?:string}|null)?.id;const auxiliaryErrors:string[]=[];
   if(modal==='client'&&!editing&&savedId&&form.contact_email?.trim()){
    const {error:contactSaveError}=await supabase!.from('contacts').insert({organization_id:orgId,client_id:savedId,name:form.contact_name?.trim()||String(data.name),email:form.contact_email.trim(),phone:form.phone?.trim()||null,role:'primary'});
    if(contactSaveError)auxiliaryErrors.push('Email contact could not be saved; add it from the customer record.');
   }
   if(modal==='client'&&!editing&&savedId&&firstProperty){
    const {error:propertySaveError}=await supabase!.from('properties').insert({organization_id:orgId,client_id:savedId,...firstProperty});
    if(propertySaveError)auxiliaryErrors.push('First property could not be saved; use Add property in this saved customer record.');
   }
   if(modal==='document'&&savedId){setDocumentInEditor(savedId);setView(form.kind==='invoice'?'invoices':'estimates');setSelectedClient(null);}
   await refresh(orgId);setModal(null);
   if(modal==='client'&&!editing&&savedId){if(view==='messages'){navigate('messages');setMessageClientId(savedId);}else{navigate('clients');setSelectedClient(savedId);}}
   setNotice(auxiliaryErrors.length?'Customer saved. '+auxiliaryErrors.join(' '):'Saved successfully.');}setBusy(false);
 }
 async function updateJobStatus(job:Job,status:Job['status']){
  if(!orgId||statusBusy||job.status===status)return;
  if(!['scheduled','in_progress'].includes(job.status)||!['in_progress','complete'].includes(status))return;
  setStatusBusy(job.id);setError('');
  try{
   if(supabase){
    const {data,error}=await supabase.from('jobs').update({status}).eq('organization_id',orgId).eq('id',job.id).eq('status',job.status).is('archived_at',null).select('id').maybeSingle();
    if(error||!data)throw new Error(error?.message||'Job status changed since you opened it. Refresh and try again.');
   }
   setStore(p=>({...p,jobs:p.jobs.map(j=>j.id===job.id?{...j,status}:j)}));
   setNotice(status==='complete'?'Job marked complete.':'Job marked in progress.');
  }catch(e){setError(e instanceof Error?e.message:'Could not update the job.');if(supabase)await refresh(orgId);}
  finally{setStatusBusy(null);}
 }
 function deleteCustomer(id:string){return remove('clients',id);}
 async function changeTrash(entry:TrashEntry,restore:boolean){
  if(!orgId||entry.record.organization_id!==orgId||trashLock.current)return;
  trashLock.current=true;setTrashBusy(true);setTrashError('');setError('');setNotice('');
  const {table,record}=entry;
  const timestamp=restore?null:new Date().toISOString();
  try{
   if(supabase){
    let query=supabase.from(table).update({archived_at:timestamp}).eq('organization_id',orgId).eq('id',record.id);
    query=restore?query.eq('archived_at',record.archived_at!):query.is('archived_at',null);
    const {data,error:saveError}=await query.select('id,archived_at').maybeSingle();
    if(saveError)throw new Error(saveError.code==='42703'||saveError.code==='PGRST204'?'The deleted-records update is not installed in this workspace yet. No change was made.':'Could not save this change. No record was permanently removed.');
    if(!data)throw new Error('The record changed in another session. Refresh and try again.');
    // Prevent an older in-flight refresh from overwriting the confirmed update.
    refreshGeneration.current++;
    setStore(prev=>setRecordArchived(prev,entry,data.archived_at));
    await refresh(orgId);
   }else{
    setStore(prev=>setRecordArchived(prev,entry,timestamp));
   }
   if(!restore){
    if(selectedClient===record.id){setSelectedClient(null);setSelectedProperty(null);}
    if(documentInEditor===record.id)setDocumentInEditor(null);
    if(editing?.id===record.id)setModal(null);
    setPendingDelete(null);
   }
   setNotice(restore?trashLabel(record)+' was restored.':trashLabel(record)+' moved to Deleted records.');
  }catch(err){const message=err instanceof Error?err.message:'Could not save this change.';if(restore)setError(message);else setTrashError(message);}
  finally{trashLock.current=false;setTrashBusy(false);}
 }
 async function remove(type:TableName,id:string){
  if(!orgId)return;
  if(isTrashTable(type)){
   const record=(store[type] as TrashRecord[]).find(r=>r.id===id&&r.organization_id===orgId);
   if(record){setTrashError('');setPendingDelete({table:type,record});}
   return;
  }
  const blocked=deletionBlock(allRecords,type,id);
  if(blocked){setError(blocked);window.scrollTo({top:0,behavior:'smooth'});return;}
  if(!confirm('Delete this '+(type==='contacts'?'contact':'property')+'? This cannot be undone.'))return;
  setError('');
  if(!supabase){
   setStore(prev=>deletionBlock(prev,type,id)?prev:{...prev,[type]:prev[type].filter(r=>r.id!==id||r.organization_id!==orgId)});
   return;
  }
  const {data:deleted,error:e}=await supabase.from(type).delete().eq('organization_id',orgId).eq('id',id).select('id');
  if(e||!deleted?.length)setError(e?.message||'This record could not be deleted. It may have changed; refresh your workspace.');else await refresh(orgId);
 }
 async function auth(e:React.FormEvent){
  e.preventDefault();if(!supabase||busy)return;setBusy(true);setError('');setNotice('');
  try{
   if(authMode==='reset'){
    const {error:resetError}=await supabase.auth.resetPasswordForEmail(authEmail.trim(),{redirectTo:window.location.origin+'/'});
    if(resetError){setError('Could not request the password link. Wait a minute and try again.');return;}
    setNotice('If this email has an HQ account, a setup link will arrive shortly. Check the inbox and Spam. Open the newest email and follow its link.');
    return;
   }
   const result=authMode==='signin'?await supabase.auth.signInWithPassword({email:authEmail.trim(),password:authPassword}):await supabase.auth.signUp({email:authEmail.trim(),password:authPassword});
   if(result.error)setError(result.error.message);else if(authMode==='signup'&&!result.data.session)setNotice('Check your email for a confirmation link, then sign in.');
  }catch{setError('Could not reach HQ sign-in. Please try again.');}finally{setBusy(false);}
 }
 async function completePasswordRecovery(e:React.FormEvent){
  e.preventDefault();if(!supabase||recovery!=='ready'||busy)return;
  if(newPassword.length<12||newPassword!==confirmPassword){setError('Use at least 12 characters and make sure both passwords match.');return;}
  setBusy(true);setError('');
  try{
   const {error:e}=await supabase.auth.updateUser({password:newPassword});
   if(e){setError(e.message);return;}
   setNewPassword('');setConfirmPassword('');
   // Leave other signed-in devices alone when setting the shared account's first password.
   await supabase.auth.signOut({scope:'local'});
   window.location.replace(window.location.origin+'/?password=updated');
  }catch{setError('Could not set the password. Try again from the latest setup email.');}finally{setBusy(false);}
 }
 async function createOrg(){if(!supabase||!userId)return;setBusy(true);const {data,error:e}=await supabase.from('organizations').insert({name:'Just The Guy Gutters & Exteriors',owner_id:userId}).select('id').single();if(e)setError(e.message);else{setOrgId(data.id);await refresh(data.id);}setBusy(false);}
 function editDocumentInPlace(d:Document){setDocumentInEditor(d.id);setSelectedClient(null);setView(d.kind==='estimate'?'estimates':'invoices');}
 function newDocument(kind:'estimate'|'invoice', clientId?:string, propertyId?:string, jobId?:string){
  if(clientId&&allRecords.clients.some(c=>c.id===clientId&&c.archived_at)){setModal(null);setError('Restore this customer from Tools → Deleted records before creating a new document.');return;}
  setModal(null);setDocumentInEditor(null);setError('');setCreatingDocument({kind,clientId:clientId||selectedClient||'',propertyId:propertyId||'',jobId:jobId||''});setSelectedClient(null);setView(kind==='estimate'?'estimates':'invoices');
 }
 async function saveNewDocument(draft:NewDocumentDraft):Promise<string>{
  if(!orgId)throw new Error('No organization selected');
  setBusy(true);
  const {items,...document}=draft;
  const row={...document,organization_id:orgId};
  try{
   if(!configured){
    const id=uid();
    const {new_customer_name,new_customer_phone,new_property_street,new_property_city,new_property_zip,...savedRow}=row;
    const customer:Client|null=new_customer_name?{id:uid(),organization_id:orgId,name:new_customer_name,type:'residential',phone:new_customer_phone||null,notes:null}:null;
    const clientId=customer?.id||savedRow.client_id;
    const contact:Contact|null=customer?{id:uid(),organization_id:orgId,client_id:clientId,name:customer.name,email:savedRow.recipient_email,phone:customer.phone,role:savedRow.kind==='estimate'?'estimates':'billing'}:null;
    const property:Property|null=new_property_street?{id:uid(),organization_id:orgId,client_id:clientId,label:'Service property',address_line1:new_property_street,city:new_property_city||'',state:'MI',postal_code:new_property_zip||'',notes:null}:null;
    const prefix=`${savedRow.kind==='estimate'?'EST':'INV'}-${new Date().getFullYear()}-`;
    const nextNumber=allRecords.documents.reduce((max,d)=>d.kind===savedRow.kind&&d.number.startsWith(prefix)&&/^\d+$/.test(d.number.slice(prefix.length))?Math.max(max,Number(d.number.slice(prefix.length))):max,0)+1;
    const localNumber=savedRow.number||prefix+String(nextNumber).padStart(4,'0');
    if(allRecords.documents.some(d=>d.kind===savedRow.kind&&d.number===localNumber))throw new Error('This document number is already in use. Choose another number.');
    const saved={...savedRow,number:localNumber,id,client_id:clientId,property_id:property?.id||savedRow.property_id,recipient_contact_id:contact?.id||savedRow.recipient_contact_id,created_at:new Date().toISOString()};
    const key=`jtg-billing-v06-${orgId}`;
    const old=JSON.parse(localStorage.getItem(key)||'{}');
    localStorage.setItem(key,JSON.stringify({...old,items:[...(old.items||[]),...items.map(({id:_temp,...i})=>({...i,id:uid(),organization_id:orgId,document_id:id}))]}));
    if(saved.kind==='estimate'){
     const savedCustomer=customer||store.clients.find(c=>c.id===saved.client_id);
     const savedProperty=property||store.properties.find(p=>p.id===saved.property_id&&p.client_id===saved.client_id);
     demoNewEstimate.current={doc:saved as Document,scope:presentCustomerDocument({...saved,status:'sent'},items,0,savedCustomer?.name||'',savedProperty?[savedProperty.address_line1,savedProperty.city,savedProperty.state,savedProperty.postal_code].filter(Boolean).join(', '):''),special:specialOrderFromDocument(saved)};
    }
    setStore(p=>({...p,clients:customer?[...p.clients,customer]:p.clients,contacts:contact?[...p.contacts,contact]:p.contacts,properties:property?[...p.properties,property]:p.properties,documents:[...p.documents,saved as Document]}));
    setNotice('Draft saved in this browser (demo mode).');
    return id;
   }
   const {show_measurements,special_order,special_order_details,special_order_max_amount,...draftHeader}=document;
   const args={org:orgId,header:{...draftHeader,client_id:draftHeader.client_id||null},lines:items.map(({id:_temp,...item})=>item)};
   const {data:id,error:saveError}=await supabase!.rpc('hq_create_billing_draft_with_display',{...args,show_measurements:show_measurements===true,enabled:special_order===true,details:special_order_details??null,maximum_amount:special_order_max_amount??null});
   if(saveError||!id)throw new Error(saveError?.message||'Unable to save the draft.');
   await refresh(orgId);
   return id;
  }finally{setBusy(false)}
 }
 async function demoConvertEstimate(source:Document,lines:Array<{id:string;item_name?:string|null;description:string;quantity:number;unit:string;unit_price:number;tax_rate:number;discount_type?:string;discount_value?:number;catalog_item_id?:string|null;cost_snapshot?:number|null;measurement_snapshot?:Record<string,unknown>|null}>){
  if(configured||source.kind!=='estimate'||source.status!=='approved')throw new Error('Only an approved demo estimate can be converted.');
  const existing=allRecords.documents.find(d=>d.source_estimate_id===source.id);
  if(existing?.archived_at)throw new Error('An invoice already exists for this estimate. Restore it under Tools → Deleted records.');
  if(existing)return existing.id;
  if(allRecords.documents.some(d=>d.kind==='invoice'&&d.status!=='void'&&!d.source_estimate_id&&d.client_id===source.client_id&&d.property_id===source.property_id&&d.job_id===source.job_id&&d.title===source.title&&d.amount===source.amount))throw new Error('A matching invoice already exists. Review it before preparing another invoice.');
  if(!lines.length)throw new Error('The estimate has no saved line items.');
  const contacts=store.contacts.filter(c=>c.client_id===source.client_id&&c.email);
  const contact=contacts.find(c=>c.role==='billing')||contacts.find(c=>c.role==='primary')||contacts[0];
  const items:DraftItem[]=lines.map(i=>({...i,item_name:i.item_name||i.description,discount_type:i.discount_type==='percent'?'percent':'amount',discount_value:i.discount_value||0}));
  const id=await saveNewDocument({kind:'invoice',show_measurements:source.show_measurements===true,number:'',status:'draft',client_id:source.client_id,property_id:source.property_id,job_id:source.job_id,recipient_contact_id:contact?.id||source.recipient_contact_id,recipient_email:contact?.email||source.recipient_email,title:source.title,amount:source.amount,issue_date:localToday(),due_date:null,purchase_order:source.purchase_order||null,contract_terms:source.contract_terms||'',notes:source.notes||'',items});
  setStore(prev=>({...prev,documents:prev.documents.map(d=>d.id===id?{...d,source_estimate_id:source.id}:d)}));
  return id;
 }
 async function prepareJobFromEstimate(source:Document){
  if(!orgId||source.kind!=='estimate'||source.status!=='approved')throw new Error('Only an approved estimate can become a work order.');
  let job=allRecords.jobs.find(j=>j.id===source.job_id||j.source_estimate_id===source.id);
  if(job?.archived_at)throw new Error('This work order is in Deleted records. Restore it before scheduling.');
  if(!job&&supabase){
   const {data:id,error}=await supabase.rpc('hq_job_from_estimate',{org:orgId,estimate_id:source.id});
   if(error||!id)throw new Error(error?.code==='PGRST202'?'The protected work-order conversion update is not installed in this test workspace yet. No job was created.':error?.message||'Unable to prepare work order.');
   const {data,error:loadError}=await supabase.from('jobs').select('*').eq('id',id).eq('organization_id',orgId).single();
   if(loadError||!data)throw new Error('The job may have been created. Reopen the estimate to retry safely.');
   job=data as Job;await refresh(orgId);
   if(job.archived_at)throw new Error('This work order is in Deleted records. Restore it before scheduling.');
  }else if(!job){
   if(store.jobs.some(j=>j.client_id===source.client_id&&j.property_id===source.property_id&&j.title===source.title&&!closedJob(j)&&!j.source_estimate_id))throw new Error('An open work order already matches this estimate. Review it before creating another.');
   job={id:uid(),organization_id:orgId,client_id:source.client_id,property_id:source.property_id,title:source.title,status:'approved',scheduled_date:null,notes:source.notes,source_estimate_id:source.id};
   const saved=job;setStore(prev=>({...prev,jobs:[...prev.jobs,saved]}));
  }
  navigate('jobs');setJobFilter('all');openForm('job',job);
  setNotice('Work order ready. Choose a date when scheduling is confirmed; no customer message was sent.');
 }
 async function sendNewDocument(documentId:string,recipient:string,photoIds:string[]=[],estimatePdfOnly=false):Promise<BillingSendResult>{
  if(!supabase||!configured||orgId==='demo'){
   const packet=demoNewEstimate.current;
   if(packet?.doc.id===documentId){
    if(packet.doc.recipient_email!==recipient)throw new Error('The saved recipient changed. Reopen the draft before preparing a new test.');
    const signingPacketId=prepareDemoSigningPacket(localStorage,packet.doc,packet.scope,packet.special);
    return {...recordDemoBillingSend(documentId,recipient,photoIds),signingPacketId};
   }
   return recordDemoBillingSend(documentId,recipient,photoIds);
  }
  setBusy(true);setError('');
  try{
   const {data:{session},error:sessionError}=await supabase.auth.getSession();
   if(sessionError||!session?.access_token)throw new Error('Sign in again before sending this document.');
   const result=await sendBillingRequest(session.access_token,documentId,recipient,photoIds,estimatePdfOnly);
   if(orgId)await refresh(orgId).catch(()=>{});
   return result;
  }finally{setBusy(false)}
 }
 function openSavedDocument(id:string){
  setCreatingDocument(null);setDocumentInEditor(id);
  if(configured&&orgId)void refresh(orgId);
 }
 async function googleAction(action:'connect'|'status'|'sync'){
  if(!supabase){setNotice('Connect Supabase first to use Google Calendar.');return;}
  setGoogleBusy(true);setError('');
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token)throw new Error('Sign in again before connecting Google.');
   const response=await fetch('/api/google/'+action,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token}});
   const payload=await response.json();if(!response.ok)throw new Error(payload.error||'Google Calendar request failed');
   if(action==='connect'){window.location.assign(payload.url);return;}
   if(action==='status')setGoogleConnected(Boolean(payload.connected));
   if(action==='sync')setNotice(`Synced ${payload.synced} scheduled job(s) to Google Calendar.${payload.failed?' '+payload.failed+' failed; check your connection.':''}`);
  }catch(err){setError(err instanceof Error?err.message:'Google Calendar error');}finally{setGoogleBusy(false);}
 }
 useEffect(()=>{if(configured&&userId)void googleAction('status');},[userId]);
 async function businessEmailAction(connect=false){
  if(!supabase||!userId)return;
  if(connect&&gmailConnectLock.current)return;
  if(connect){gmailConnectLock.current=true;setError('');}
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token)throw new Error('Sign in again before connecting Gmail.');
   const res=await fetch('/api/business-gmail',{method:connect?'POST':'GET',headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});
   const info=await res.json();
   if(!res.ok)throw new Error(info.error||'Business Gmail is unavailable.');
   if(connect){const url=new URL(info.url);if(url.origin!=='https://accounts.google.com')throw new Error('Invalid Google sign-in address.');window.location.assign(url.toString());}
   else setGmailConnected(info.configured===true?info.connected:null);
  }catch(e){if(connect)setError(e instanceof Error?e.message:'Business Gmail is unavailable.');}
  finally{if(connect)gmailConnectLock.current=false;}
 }
 useEffect(()=>{setGmailConnected(null);if(configured&&userId)void businessEmailAction();},[userId]);
 function selectCalendarDay(day:string){setCalendarDay(day);setCalendarMonth(day.slice(0,7));}
 function moveCalendar(direction:number){if(calendarView==='month'){selectCalendarDay(shiftMonth(calendarMonth,direction)+'-01');return;}selectCalendarDay(shiftDate(calendarDay,direction*(calendarView==='week'?7:1)));}
 function newJobOnDate(day:string,clientId?:string,propertyId?:string){
  const customerId=clientId||'';
  const customerProperties=store.properties.filter(p=>p.client_id===customerId);
  openForm('job',undefined,customerId);
  setForm(f=>({...f,client_id:customerId,property_id:propertyId||(customerProperties.length===1?customerProperties[0].id:''),scheduled_date:day,status:'scheduled',calendar_intake:'yes',new_customer:customerId||store.clients.length?'':'yes'}));
 }
 function navigate(v:HQView){setView(v);setMessageClientId(undefined);setDocumentInEditor(null);setCreatingDocument(null);setSelectedClient(null);setSelectedProperty(null);setSearch('');setSidebar(false);}
 if(!ready)return <div className="centerPage">Loading Just The Guy HQ…</div>;
 if(configured&&(isRecoveryCallback||recovery!=='none'))return <div className="authPage hqBrandedAuth"><div className="authCard">
  <img className="hqAuthLogo" src="/jtg-email-logo.png" alt="Just The Guy Gutters & Exteriors"/>
  <h1>Set your HQ password</h1>
  {recovery==='checking'||recovery==='none'?<p>Checking the setup link…</p>:recovery==='invalid'?<><p>This password link is invalid or expired. Request a new one from the HQ sign-in page.</p><a className="outline" href="/">Back to sign in</a></>:<form onSubmit={completePasswordRecovery} className="formStack">
   <p>Choose a unique password for HQ. Don’t use your Gmail password.</p>
   {error&&<div role="alert" className="error">{error}</div>}
   <label>New password<input type="password" autoComplete="new-password" minLength={12} required value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label>
   <label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label>
   <button className="primary" disabled={busy}>{busy?'Setting password…':'Set HQ password'}</button>
  </form>}
 </div></div>;
 if(configured&&!userId)return <div className="authPage hqBrandedAuth"><div className="authCard">
  <img className="hqAuthLogo" src="/jtg-email-logo.png" alt="Just The Guy Gutters & Exteriors"/>
  <span className="eyebrow hqAuthSlogan">I Know Just The Guy.</span>
  <h1>{authMode==='reset'?'Set or reset your HQ password':'Just The Guy HQ'}</h1>
  <p>{authMode==='reset'?'Enter the email for your existing HQ account. We’ll send a secure setup link.':'Sign in to your private business workspace.'}</p>
  {notice&&<div role="status" className="success">{notice}</div>}{error&&<div role="alert" className="error">{error}</div>}
  <form onSubmit={auth} className="formStack">
   <label>Email<input type="email" autoComplete="username" required value={authEmail} onChange={e=>setAuthEmail(e.target.value)}/></label>
   {authMode!=='reset'&&<label>Password<input type="password" autoComplete={authMode==='signup'?'new-password':'current-password'} minLength={6} required value={authPassword} onChange={e=>setAuthPassword(e.target.value)}/></label>}
   <button className="primary" disabled={busy}>{busy?'Please wait…':authMode==='reset'?'Email me a setup link':authMode==='signin'?'Sign in':'Create account'}</button>
  </form>
  {authMode==='signin'&&<button type="button" className="textButton" onClick={()=>{setAuthMode('reset');setAuthPassword('');setError('');setNotice('')}}>Set or reset HQ password</button>}
  <button type="button" className="textButton" onClick={()=>{setAuthMode(authMode==='signin'?'signup':'signin');setAuthPassword('');setError('');setNotice('')}}>{authMode==='signin'?'Need an account? Sign up':'Back to sign in'}</button>
 </div></div>;
 if(configured&&!orgId)return <div className="authPage hqBrandedAuth"><div className="authCard"><img className="hqAuthLogo" src="/jtg-email-logo.png" alt="Just The Guy Gutters & Exteriors"/><span className="hqAuthSlogan">I Know Just The Guy.</span><h1>Welcome to HQ</h1><p>Create your company workspace to get started.</p>{error&&<div className="error">{error}</div>}<button className="primary" onClick={createOrg} disabled={busy}>Create Just The Guy workspace</button><button className="textButton" onClick={()=>supabase?.auth.signOut()}>Sign out</button></div></div>;
 return <div className="appShell">
  <aside className={'sidebar '+(sidebar?'mobileOpen':'')}><div className="brand"><img className="hqSidebarLogo" src="/jtg-email-logo.png" alt="Just The Guy"/><div><strong>Just The Guy <span>HQ</span></strong><small>Gutters & Exteriors</small></div></div><nav aria-label="Main navigation"><button className={view==='dashboard'?'active':''} onClick={()=>navigate('dashboard')}><LayoutDashboard size={19}/> Dashboard</button><button className={view==='messages'?'active':''} onClick={()=>navigate('messages')}><MessageSquare size={19}/> Messages</button><button className={view==='inquiries'?'active':''} onClick={()=>navigate('inquiries')}><Inbox size={19}/> Inquiries</button><button className={view==='calendar'?'active':''} onClick={()=>navigate('calendar')}><CalendarDays size={19}/> Schedule</button><button className={view==='clients'?'active':''} onClick={()=>navigate('clients')}><Users size={19}/> Customers</button><button className={view==='jobs'?'active':''} onClick={()=>navigate('jobs')}><BriefcaseBusiness size={19}/> Jobs</button><button className={view==='estimates'?'active':''} onClick={()=>navigate('estimates')}><FileText size={19}/> Estimates</button>{(orgId==='demo'||typeof window!=='undefined'&&window.location.hostname==='home-page-git-hq-reliability-dec17-just-the-guy.vercel.app')&&<button className={view==='signatures'?'active':''} onClick={()=>navigate('signatures')}><FileSignature size={19}/> Signatures</button>}<button className={view==='invoices'?'active':''} onClick={()=>navigate('invoices')}><Receipt size={19}/> Invoices</button>{orgId==='demo'&&<button className={(view==='notifications'?'active ':'')+'hqNotificationNav'} data-unread={unreadSigning>0} onClick={()=>navigate('notifications')}><Bell size={19}/> Notifications {unreadSigning>0&&<span aria-label={unreadSigning+' unread'} className="hqNotificationBadge">{unreadSigning}</span>}</button>}<button className={['more','materials','hours','measurements','suppliers','payroll','reports','jobmap','deleted'].includes(view)?'active':''} onClick={()=>navigate('more')}><MoreHorizontal size={19}/> Tools</button></nav><div className="sidebarFoot"><div className="demoNote">{configured?'● Secure Supabase mode':'● Demo mode — browser storage only'}</div>{configured&&<button className="logout" onClick={()=>supabase?.auth.signOut()}><LogOut size={17}/> Sign out</button>}</div></aside>
  <main className={'main'+(view==='dashboard'?' hqDashboardMain':'')}><header className="topbar"><button className="iconBtn mobileMenu" aria-label="Open menu" onClick={()=>setSidebar(!sidebar)}><Menu/></button><div><h1>{selected?'Customer details':view==='dashboard'?'Dashboard':view==='clients'?'Customers':view==='estimates'?'Estimates':view==='invoices'?'Invoices':view==='materials'?'Materials':view==='hours'?'Employee Hours':view==='calendar'?'Calendar':view==='measurements'?'Measurements':view==='suppliers'?'Supplier Prices':view==='payroll'?'Payroll Tracker':view==='reports'?'Stats & Reports':view==='jobmap'?'Job Map':view==='more'?'Tools':view==='deleted'?'Deleted records':view==='inquiries'?'Website inquiries':view==='messages'?'Customer messages':view==='notifications'?'Notifications':view==='signatures'?'Signatures':'Jobs'}</h1><p>{selected?'Manage contacts, properties and jobs':view==='dashboard'?'Your business at a glance':view==='clients'?'Every customer, property and contact in one place':view==='estimates'?'Quotes and approval contacts':view==='invoices'?'Billing recipients and payment tracking':view==='calendar'?'Customer, service, and location on every scheduled job':view==='more'?'Jobs, estimates, invoices, and additional tools':view==='deleted'?'Recover removed HQ records':view==='inquiries'?'New requests from your customer website':view==='messages'?'One place for customer replies and team notes':view==='notifications'?'Review your signing notifications':view==='signatures'?'All your test signing records in one place':'Keep every project moving'}</p></div><div className="topActions"><button className="outline" onClick={()=>openForm('client')}><Plus size={17}/> New customer</button><button className="primary" onClick={()=>newJobOnDate(localToday())}><Plus size={17}/> Schedule work</button></div></header>
  {configured&&orgId&&<section className="hqWorkspaceSync" aria-label="Shared workspace sync"><div><strong>Shared workspace</strong><span>{workspaceSync.status==='paused'?'Auto-refresh paused while you edit.':workspaceSync.status==='waiting'?'Could not refresh. Showing the last loaded records.':workspaceSync.lastChecked?'Core records checked at '+new Date(workspaceSync.lastChecked).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Checking for shared changes…'}</span></div><button type="button" className="outline" disabled={workspaceSync.status==='paused'} onClick={workspaceSync.refreshNow}>Refresh shared data</button></section>}
  {!configured&&<div className="demoBanner"><strong>DEMO VERSION</strong> — You can add and edit records now. They are stored only in this browser, not secured or backed up. Set up Supabase before entering real customer information.</div>}
  {error&&!modal&&<div className="error">{error}<button onClick={()=>setError('')} aria-label="Dismiss">×</button></div>}{notice&&<div className="success">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss">×</button></div>}
  {!creatingDocument&&!documentInEditor&&!modal&&<GlobalSearch store={{...store,properties:store.properties.filter(p=>store.clients.some(c=>c.id===p.client_id))}} openCustomer={id=>{navigate('clients');setSelectedClient(id)}} openProperty={p=>{navigate('clients');setSelectedClient(p.client_id);setSelectedProperty(p.id)}} openJob={j=>{navigate('jobs');openForm('job',j)}} openDocument={editDocumentInPlace} actions={[
   {key:'customer',icon:UserPlus,title:'Add a customer',detail:'Create a new customer and their property',keywords:'new client contact',open:()=>openForm('client')},
   {key:'schedule',icon:CalendarPlus2,title:'Schedule work or an estimate',detail:'Add a job or appointment to your calendar',keywords:'new job appointment book today',open:()=>newJobOnDate(localToday())},
   {key:'estimate',icon:FileText,title:'Create an estimate',detail:'Start a branded customer quote',keywords:'new quote proposal pricing',open:()=>newDocument('estimate')},
   {key:'invoice',icon:Receipt,title:'Create an invoice',detail:'Prepare a customer bill',keywords:'new billing payment',open:()=>newDocument('invoice')},
   {key:'messages',icon:MessageSquare,title:'Customer messages',detail:'Open shared conversations and team notes',keywords:'text sms message chat communication',open:()=>navigate('messages')},
   {key:'inquiries',icon:Inbox,title:'Website inquiries',detail:'Review new customer requests',keywords:'leads contact form prospects',open:()=>navigate('inquiries')},
   {key:'calendar',icon:CalendarDays,title:'Open calendar',detail:'View the work schedule',keywords:'appointments agenda jobs',open:()=>navigate('calendar')},
   {key:'measures',icon:BriefcaseBusiness,title:'Job measurements',detail:'Measure gutters and accessories',keywords:'calculator footage linear feet materials',open:()=>navigate('measurements')},
   {key:'hours',icon:Clock3,title:'Employee hours',detail:'Review timesheets and crew hours',keywords:'clock payroll time',open:()=>navigate('hours')}
  ]}/>}
  {view==='dashboard'&&!selected&&<>
    <div className="panel mobileAgenda">
     <div className="panelHead"><div><span className="eyebrow">FIELD PLAN</span><h3>Today's to-do list</h3><p className="muted">{formatDay(localToday())} · Your scheduled jobs</p></div><span className="agendaCount">{todayJobs.length} {todayJobs.length===1?'job':'jobs'}</span></div>
     <div className="mobileTaskList">{store.jobs.filter(j=>j.scheduled_date===localToday()).length?todayJobs.map(j=><div className="mobileTaskWithAction" key={j.id}><button className="mobileTask" onClick={()=>openForm('job',j)}><span className="mobileTaskTime">{j.scheduled_start?j.scheduled_start.slice(0,5):'TODAY'}</span><span className="mobileTaskMain"><strong>{linkedStore.clients.find(c=>c.id===j.client_id)?.name||'Unknown customer'}</strong><span>{j.title}</span><small>{store.properties.find(p=>p.id===j.property_id)?.address_line1||'Property address needed'}{store.properties.find(p=>p.id===j.property_id)?.city?', '+store.properties.find(p=>p.id===j.property_id)?.city:''}</small></span><span className="pill">{pretty(j.status)}</span></button>{['scheduled','in_progress'].includes(j.status)&&<button className="outline mobileStatusAction" disabled={statusBusy!==null} onClick={()=>{const next=j.status==='scheduled'?'in_progress':'complete';if(next==='complete'&&!window.confirm('Mark '+j.title+' complete?'))return;void updateJobStatus(j,next)}}>{statusBusy===j.id?'Saving…':j.status==='scheduled'?'Start job':'Mark complete'}</button>}</div>):<div className="mobileTaskEmpty"><span className="mobileEmptyIcon"><CheckCircle2 size={21}/></span><strong>No jobs on today's list</strong><p>Schedule the day's work and it will show here.</p><button className="outline" onClick={()=>newJobOnDate(localToday())}>Schedule work</button></div>}</div>
    </div>
   <section className="hello"><div className="helloCopy"><span className="eyebrow">CREW COMMAND CENTER</span><h2>The workday, all in one view.</h2><p>Your schedule, customers, and next steps—ready when you are.</p></div><div className="helloVisual"><img className="helloPhotoImage" src="/crew-gutter-install.webp" alt="Just The Guy crew member installing gutters on a home"/><div className="helloImageShade"/><div className="helloPhotoCaption"><span>ON THE JOB</span><strong>Real crews. Real projects.</strong></div><button onClick={()=>navigate('calendar')}>Open calendar <ChevronRight size={17}/></button></div></section>
   <section className="stats statsThree"><Stat icon={<CalendarDays/>} label="Today's jobs" value={store.jobs.filter(j=>j.scheduled_date===localToday()).length}/><Stat icon={<FileText/>} label="Pending estimates" value={store.documents.filter(d=>d.kind==='estimate'&&['draft','sent'].includes(d.status)).length}/><Stat icon={<Receipt/>} label="Active unpaid invoices" value={store.documents.filter(d=>d.kind==='invoice'&&!['paid','void'].includes(d.status)).length}/></section>
   <section className="hqDashboardGrid dashboardGrid">
    <div className="panel dashboardCalendarPanel">
     <div className="panelHead dashboardCalendarHead">
      <div><span className="eyebrow">THE WORK PLAN</span><h3>Job calendar</h3><p className="muted">See the month at a glance. Select a day to open its schedule.</p></div>
      <div className="dashboardCalendarControls">
       <button className="iconBtn" aria-label="Previous month" onClick={()=>{const month=shiftMonth(calendarMonth,-1);setCalendarMonth(month);setCalendarDay(month+'-01')}}><ChevronLeft size={18}/></button>
       <strong>{monthTitle(calendarMonth)}</strong>
       <button className="iconBtn" aria-label="Next month" onClick={()=>{const month=shiftMonth(calendarMonth,1);setCalendarMonth(month);setCalendarDay(month+'-01')}}><ChevronRight size={18}/></button>
       <button className="todayButton" onClick={()=>{setCalendarMonth(localToday().slice(0,7));setCalendarDay(localToday())}}>Today</button>
      </div>
     </div>
     <div className="dashboardWeekdays">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=><span key={day}>{day}</span>)}</div>
     <div className="dashboardMonthGrid">{calendarCells(calendarMonth).map((day,index)=>{const jobs=day?store.jobs.filter(j=>j.scheduled_date===day):[];const isToday=day===localToday();return <button key={day||'blank-'+index} type="button" disabled={!day} aria-label={day?formatDay(day)+', '+jobs.length+' '+(jobs.length===1?'job':'jobs'):'Outside month'} className={'dashboardCalendarDay '+(!day?'calendarDayBlank ':'')+(isToday?'calendarDayToday':'')} onClick={()=>{if(day){setCalendarDay(day);setCalendarMonth(day.slice(0,7));navigate('calendar')}}}>{day&&<><span className="dashboardDayNumber">{Number(day.slice(-2))}</span>{isToday&&<span className="dashboardTodayLabel">Today</span>}{jobs.length>0&&<span className="dashboardJobCount"><CalendarDays size={12}/>{jobs.length} {jobs.length===1?'job':'jobs'}</span>}</>}</button>})}</div>
     <div className="dashboardCalendarFoot"><span><i/> Scheduled work</span><button className="textButton" onClick={()=>navigate('calendar')}>Open full calendar <ChevronRight size={14}/></button></div>
    </div>
    <div className="hqDashboardRight"><ActionCenter store={{...store,documents:allRecords.documents}} organizationId={orgId!} today={localToday()} onJob={j=>{navigate('jobs');openForm('job',j)}} onDocument={editDocumentInPlace}/>{orgId==='demo'&&<SigningAlerts/>}<div className="panel quickActionsPanel hqCompactActions"><div className="panelHead"><div><span className="eyebrow">START HERE</span><h3>Quick create</h3></div></div><div className="hqCompactActionGrid"><button type="button" onClick={()=>openForm('client')}><UserPlus size={19}/> Customer</button><button type="button" onClick={()=>newJobOnDate(localToday())}><CalendarPlus2 size={19}/> Schedule</button><button type="button" onClick={()=>newDocument('estimate')}><FileText size={19}/> Estimate</button><button type="button" onClick={()=>newDocument('invoice')}><Receipt size={19}/> Invoice</button></div></div></div>
    <div className="panel"><div className="panelHead"><h3>New leads</h3><button className="textButton" onClick={()=>navigate('inquiries')}>Website inquiries <ChevronRight size={15}/></button></div>{store.jobs.filter(j=>j.status==='lead').length?store.jobs.filter(j=>j.status==='lead').slice(0,5).map(j=><ScheduleRow key={j.id} job={j} store={linkedStore} onClick={()=>openForm('job',j)}/>):<Empty text="No leads marked as new. Mark a job as Lead to track it here."/>}</div>
    <div className="panel"><div className="panelHead"><h3>Pending estimates</h3><button className="textButton" onClick={()=>navigate('estimates')}>View all</button></div>{store.documents.filter(d=>d.kind==='estimate'&&['draft','sent'].includes(d.status)).length?store.documents.filter(d=>d.kind==='estimate'&&['draft','sent'].includes(d.status)).slice(0,4).map(d=><button className="miniRecord" key={d.id} onClick={()=>editDocumentInPlace(d)}><span><strong>{linkedStore.clients.find(c=>c.id===d.client_id)?.name||'Unknown customer'}</strong><small>{d.number} · {d.title}</small></span><span className="miniAmount">${Number(d.amount).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></button>):<Empty text="No pending estimates."/>}</div>
    <div className="panel"><div className="panelHead"><h3>Unpaid invoices</h3><button className="textButton" onClick={()=>navigate('invoices')}>View all</button></div>{store.documents.filter(d=>d.kind==='invoice'&&!['paid','void'].includes(d.status)).length?store.documents.filter(d=>d.kind==='invoice'&&!['paid','void'].includes(d.status)).slice(0,4).map(d=><button className="miniRecord" key={d.id} onClick={()=>editDocumentInPlace(d)}><span><strong>{store.clients.find(c=>c.id===d.client_id)?.name||'Unknown customer'}</strong><small>{d.number} · {d.title}</small></span><span className="miniAmount">${Number(d.amount).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></button>):<Empty text="No outstanding invoices."/>}</div>
    <Operations kind="materials" compact organizationId={orgId!} clients={store.clients} jobs={store.jobs} onOpen={()=>navigate('materials')}/>
    <EmployeeHours compact organizationId={orgId!} jobs={store.jobs} onOpen={()=>navigate('hours')}/>
   </section>
  </>}
  {view==='calendar'&&<section className="calendarWorkspace">
   <div className="calendarMain panel">
    <div className="calendarHeader"><div><span className="eyebrow">JOB SCHEDULE</span><h2>Calendar</h2><p className="muted">Choose a date to see the customer's name, service and property address.</p></div><button className="primary" onClick={()=>newJobOnDate(calendarDay)}><Plus size={16}/> New appointment</button></div>
    <div className="calendarToolbar refinedToolbar"><div className="calendarSwitch"><button aria-label={'Previous '+calendarView} onClick={()=>moveCalendar(-1)}><ChevronLeft size={18}/></button><strong>{calendarView==='month'?monthTitle(calendarMonth):calendarView==='day'?formatDay(calendarDay):'Week of '+formatDay(shiftDate(calendarDay,-new Date(calendarDay+'T12:00:00Z').getUTCDay()))}</strong><button aria-label={'Next '+calendarView} onClick={()=>moveCalendar(1)}><ChevronRight size={18}/></button></div><div className="calendarViewActions">{(["month","week","day"] as const).map(mode=><button className={calendarView===mode?"primary":"outline"} key={mode} onClick={()=>setCalendarView(mode)}>{pretty(mode)}</button>)}<button className="outline" onClick={()=>selectCalendarDay(localToday())}>Today</button></div></div>
    <div className={"calendarGrid modernCalendar calendar"+calendarView}>{(calendarView==='day'?['Selected day']:['Sun','Mon','Tue','Wed','Thu','Fri','Sat']).map(day=><div key={day} className="calendarDayName">{day}</div>)}{(calendarView==='month'?calendarCells(calendarMonth):calendarView==='day'?[calendarDay]:(()=>{const d=new Date(calendarDay+'T12:00:00');d.setDate(d.getDate()-d.getDay());return Array.from({length:7},(_,i)=>{const q=new Date(d);q.setDate(d.getDate()+i);return q.getFullYear()+'-'+String(q.getMonth()+1).padStart(2,'0')+'-'+String(q.getDate()).padStart(2,'0')})})()).map((day,index)=>{const jobs=store.jobs.filter(j=>j.scheduled_date===day);return <button type="button" disabled={!day} aria-label={day?`${formatDay(day)}, ${jobs.length} jobs`:'Outside month'} aria-pressed={day===calendarDay} className={'monthTile '+(!day?'monthTileEmpty ':'')+(day===calendarDay?'monthTileSelected ':'')+(day===localToday()?'monthTileToday':'')} key={index} onClick={()=>day&&selectCalendarDay(day)}>{day&&<><span className="monthNumber">{Number(day.slice(-2))}</span><div className="tileEvents">{jobs.slice(0,calendarView==='month'?2:20).map(j=><span key={j.id} className={'tileEvent '+(j.status==='complete'?'tileDone':'')} title={`${linkedStore.clients.find(c=>c.id===j.client_id)?.name||'Customer'} — ${j.title}`}><i/>{linkedStore.clients.find(c=>c.id===j.client_id)?.name||'Customer'}{calendarView!=='month'&&j.scheduled_start?' · '+j.scheduled_start.slice(0,5):''}</span>)}{jobs.length>(calendarView==='month'?2:20)&&<span className="moreEvents">+{jobs.length-(calendarView==='month'?2:20)} more</span>}</div>{jobs.length>0&&<span className="mobileEventCount">{jobs.length} job{jobs.length>1?'s':''}</span>}</>}</button>})}</div>
   </div>
   <div className="calendarSide"><div className="panel"><div className="agendaHeading"><span className="eyebrow">SELECTED DAY</span><h3>{formatDay(calendarDay)}</h3><p className="muted">{store.jobs.filter(j=>j.scheduled_date===calendarDay).length} job(s) scheduled</p></div><div className="agendaRows">{store.jobs.filter(j=>j.scheduled_date===calendarDay).length?sortedJobs(store.jobs.filter(j=>j.scheduled_date===calendarDay)).map(j=><ScheduleRow key={j.id} job={j} store={linkedStore} onClick={()=>openForm('job',j)}/>):<Empty text="Nothing scheduled for this date."/>}</div><button className="agendaAdd" onClick={()=>newJobOnDate(calendarDay)}><Plus size={16}/> Schedule a job on this day</button></div>
   <div className="panel googleCard"><div className="googleHeading"><CalendarDays size={22}/><div><h3>Google Calendar</h3><p className="muted">{googleConnected?'Account connected':'Connect your Google account'}</p></div></div><p className="googleDescription">Export scheduled HQ jobs to your primary Google Calendar, using appointment times when entered. Sync is manual and one-way for now.</p>{!configured?<p className="muted">Supabase sign-in is required before linking Google.</p>:<button className="outline" disabled={googleBusy} onClick={()=>void googleAction(googleConnected?'sync':'connect')}><RefreshCw size={15}/>{googleBusy?'Working…':googleConnected?'Sync jobs to Google':'Connect Google Calendar'}</button>}{googleConnected&&<p className="muted googleTip">New or edited HQ jobs appear in Google after you click Sync. Changes made in Google won't return to HQ yet.</p>}</div></div>
  </section>}
  {(['measurements','suppliers','reports','jobmap'] as string[]).includes(view)&&<FieldTools view={view as 'measurements'|'suppliers'|'payroll'|'reports'|'jobmap'} initialJobId={measurementJob} organizationId={orgId!} jobs={view==='reports'?allRecords.jobs:store.jobs} clients={linkedStore.clients} properties={store.properties} documents={view==='reports'?allRecords.documents.filter(d=>!d.archived_at||d.status!=='draft'):store.documents}/>}
  {view==='hours'||view==='payroll'?<EmployeeHours organizationId={orgId!} jobs={store.jobs}/>:null}
  {view==='materials'&&<Operations kind="materials" organizationId={orgId!} clients={store.clients} jobs={store.jobs}/>}
  {view==='more'&&<section className="panel"><div className="panelHead"><div><h3>Tools</h3><p className="muted">Materials, employee hours, measurements, and reports.</p></div></div><div className="moreGrid"><button onClick={()=>navigate('deleted')}><Trash2/><strong>Deleted records</strong><small>Restore removed customers, jobs, estimates and invoices</small><ChevronRight size={17}/></button><button onClick={()=>navigate('inquiries')}><Inbox/><strong>Website inquiries</strong><small>New leads from the public site</small><ChevronRight size={17}/></button><button onClick={()=>navigate('messages')}><MessageSquare/><strong>Customer messages</strong><small>Shared conversations and team notes</small><ChevronRight size={17}/></button><button onClick={()=>navigate('jobs')}><BriefcaseBusiness/><strong>Jobs</strong><small>Work orders and statuses</small><ChevronRight size={17}/></button><button onClick={()=>navigate('estimates')}><FileText/><strong>Estimates</strong><small>Quotes and approvals</small><ChevronRight size={17}/></button><button onClick={()=>navigate('invoices')}><Receipt/><strong>Invoices</strong><small>Billing and payments</small><ChevronRight size={17}/></button>{(orgId==='demo'||typeof window!=='undefined'&&window.location.hostname==='home-page-git-hq-reliability-dec17-just-the-guy.vercel.app')&&<button onClick={()=>navigate('signatures')}><FileSignature/><strong>Signatures</strong><small>Review or test estimate signing</small><ChevronRight size={17}/></button>}<button onClick={()=>navigate('materials')}><Package/><strong>Materials</strong><small>Ordering and job material lists</small><ChevronRight size={17}/></button><button onClick={()=>navigate('hours')}><Clock3/><strong>Employees & hours</strong><small>Individual timesheets, calendars & pay history</small><ChevronRight size={17}/></button><button onClick={()=>navigate('measurements')}><BriefcaseBusiness/><strong>Job measurements</strong><small>Run lengths, colors & accessories</small><ChevronRight size={17}/></button><button onClick={()=>navigate('suppliers')}><Package/><strong>Supplier prices</strong><small>ABC Supply, Michigan Aluminum & more</small><ChevronRight size={17}/></button><button onClick={()=>navigate('payroll')}><Clock3/><strong>Employee pay history</strong><small>Individual employee payment records</small><ChevronRight size={17}/></button><button onClick={()=>navigate('reports')}><LayoutDashboard/><strong>Stats & reports</strong><small>Leads and job trends</small><ChevronRight size={17}/></button><button onClick={()=>navigate('jobmap')}><MapPin/><strong>Completed jobs</strong><small>Open job locations on maps</small><ChevronRight size={17}/></button></div></section>}
  {view==='deleted'&&<DeletedRecords entries={trashedRecords(allRecords,orgId!)} busy={trashBusy} onRestore={entry=>void changeTrash(entry,true)}/>}
  {view==='inquiries'&&<WebsiteInquiries organizationId={orgId!} store={store} onOpenCustomer={id=>{navigate('clients');setSelectedClient(id)}} onLinkCustomer={async({customer,contact})=>{if(orgId&&configured)await refresh(orgId);else if(customer||contact)setStore(prev=>({...prev,clients:customer&&!prev.clients.some(c=>c.id===customer.id)?[...prev.clients,customer]:prev.clients,contacts:contact&&!prev.contacts.some(c=>c.id===contact.id)?[...prev.contacts,contact]:prev.contacts}))}}/>}
  {view==='notifications'&&orgId==='demo'&&<SigningAlerts/>}
  {view==='signatures'&&orgId==='demo'&&<Signatures/>}
  {view==='signatures'&&orgId!=='demo'&&typeof window!=='undefined'&&window.location.hostname==='home-page-git-hq-reliability-dec17-just-the-guy.vercel.app'&&<SigningTestOffice documents={store.documents} getToken={async()=>{const result=await supabase?.auth.getSession();return result?.data.session?.access_token;}}/>}
  {view==='messages'&&<CustomerMessaging key={messageClientId||'all'} organizationId={orgId!} clients={store.clients} contacts={store.contacts} initialClientId={messageClientId} viewerUserId={userId} onCreateCustomer={()=>openForm('client')} onOpenCustomer={id=>{navigate('clients');setSelectedClient(id)}}/>}
  {view==='clients'&&!selected&&<section className="panel"><div className="panelHead stackMobile"><div><h3>All customers</h3><p className="muted">Keep HOA and residential accounts organized.</p></div><button className="primary" onClick={()=>openForm('client')}><Plus size={17}/> Add customer</button></div><div className="searchWrap"><Search size={18}/><input type="search" aria-label="Search customers" placeholder="Search by name, phone, email, or address…" value={search} onChange={e=>setSearch(e.target.value)}/></div>{matching.length?matching.map(c=><div className="hqCustomerListRow" key={c.id}><button className="customerRow" onClick={()=>{setSelectedClient(c.id);setSelectedProperty(null)}}><div className="rowIcon"><Building2 size={19}/></div><div className="rowMain"><strong>{c.name}</strong><small>{pretty(c.type)} · {store.properties.filter(p=>p.client_id===c.id).length} properties · {store.contacts.filter(k=>k.client_id===c.id).length} contacts</small></div><ChevronRight size={19}/></button><button type="button" className="hqCustomerDelete" onClick={()=>void deleteCustomer(c.id)} aria-label={'Delete customer '+c.name} title={'Delete '+c.name}><Trash2 size={16}/><span>Delete</span></button></div>):<Empty text="No matching customers. Add your first customer to begin."/>}</section>}
  {view==='clients'&&selected&&<><button className="back" onClick={()=>setSelectedClient(null)}><ArrowLeft size={17}/> Back to customers</button><section className="clientHero"><div className="clientAvatar"><Building2 size={25}/></div><div className="clientInfo"><span className="eyebrow">{pretty(selected.type)} account</span><h2>{selected.name}</h2>{selected.phone&&<p><Phone size={15}/>{selected.phone}</p>}{selected.notes&&<p className="muted">{selected.notes}</p>}</div><div className="clientActions"><button className="outline" onClick={()=>{navigate('messages');setMessageClientId(selected.id)}}><MessageSquare size={16}/> Messages</button><button className="outline" onClick={()=>openForm('client',selected)}><Pencil size={16}/> Edit</button><button type="button" className="hqCustomerDelete" onClick={()=>void deleteCustomer(selected.id)}><Trash2 size={16}/> Delete customer</button></div></section><section className="recordSection"><div className="sectionHeading"><div><h3>Contacts</h3><p>Choose a separate contact for estimates, billing or property access.</p></div><button className="outline" onClick={()=>openForm('contact',undefined,selected.id)}><Plus size={16}/> Add contact</button></div><div className="recordGrid">{store.contacts.filter(k=>k.client_id===selected.id).map(k=><div className="recordCard" key={k.id}><span className={'roleBadge '+k.role}>{pretty(k.role)}</span><h4>{k.name}</h4>{k.email&&<p><Mail size={14}/>{k.email}</p>}{k.phone&&<p><Phone size={14}/>{k.phone}</p>}<div className="cardActions"><button onClick={()=>openForm('contact',k)}><Pencil size={15}/> Edit</button><button onClick={()=>remove('contacts',k.id)}><Trash2 size={15}/></button></div></div>)}<button className="addCard" onClick={()=>openForm('contact',undefined,selected.id)}><Plus/> Add contact</button></div></section><section className="recordSection"><div className="sectionHeading"><div><h3>Properties</h3><p>Select a property to see only its jobs, estimates, and invoices.</p></div><button className="outline" onClick={()=>openForm('property',undefined,selected.id)}><Plus size={16}/> Add property</button></div><div className="recordGrid">{store.properties.filter(p=>p.client_id===selected.id).map(p=><div className="recordCard" key={p.id}><span className="miniLabel">PROPERTY</span><h4>{p.label}</h4><p><MapPin size={14}/>{p.address_line1}, {p.city}, {p.state} {p.postal_code}</p><div className="cardActions"><button onClick={()=>setSelectedProperty(selectedProperty===p.id?null:p.id)}><ChevronRight size={15}/> {selectedProperty===p.id?'Close details':'Open property'}</button><button onClick={()=>openForm('property',p)}><Pencil size={15}/> Edit</button><button onClick={()=>remove('properties',p.id)}><Trash2 size={15}/></button></div></div>)}<button className="addCard" onClick={()=>openForm('property',undefined,selected.id)}><Plus/> Add property</button></div>{activeProperty?.client_id===selected.id&&<div className="propertyDetail"><div className="sectionHeading"><div><h3>{activeProperty.label}</h3><p>{activeProperty.address_line1}, {activeProperty.city}, {activeProperty.state}</p></div><button className="outline" onClick={()=>setSelectedProperty(null)}>Close</button></div><h4>Jobs at this property</h4>{store.jobs.filter(j=>j.property_id===activeProperty.id).map(j=><JobRow key={j.id} job={j} store={linkedStore} edit={()=>openForm('job',j)} measure={()=>{setMeasurementJob(j.id);navigate('measurements')}} del={()=>remove('jobs',j.id)}/>)}<button className="outline" onClick={()=>{newJobOnDate(localToday(),selected.id,activeProperty.id)}}><Plus size={15}/> New job here</button><h4>Estimates and invoices for this property</h4>{store.documents.filter(d=>d.property_id===activeProperty.id).map(d=><DocumentRow key={d.id} doc={d} store={linkedStore} edit={()=>editDocumentInPlace(d)} del={()=>remove('documents',d.id)}/>)}<div className="cardActions"><button onClick={()=>newDocument('estimate',selected.id,activeProperty.id)}><Plus size={15}/> New estimate</button><button onClick={()=>newDocument('invoice',selected.id,activeProperty.id)}><Plus size={15}/> New invoice</button></div></div>}</section><section className="recordSection"><div className="sectionHeading"><div><h3>Jobs</h3><p>All work associated with this customer.</p></div><button className="outline" onClick={()=>newJobOnDate(localToday(),selected.id)}><Plus size={16}/> Add job</button></div><div className="panel slim">{store.jobs.filter(j=>j.client_id===selected.id).map(j=><JobRow key={j.id} job={j} store={linkedStore} edit={()=>openForm('job',j)} measure={()=>{setMeasurementJob(j.id);navigate('measurements')}} del={()=>remove('jobs',j.id)}/>)}{!store.jobs.some(j=>j.client_id===selected.id)&&<Empty text="No jobs for this customer yet."/>}</div></section><section className="recordSection"><div className="sectionHeading"><div><h3>Estimates & invoices</h3><p>All documents for this customer; each has its own recipient.</p></div><div className="cardActions"><button onClick={()=>newDocument('estimate',selected.id)}>+ Estimate</button><button onClick={()=>newDocument('invoice',selected.id)}>+ Invoice</button></div></div><div className="panel slim">{store.documents.filter(d=>d.client_id===selected.id).map(d=><DocumentRow key={d.id} doc={d} store={linkedStore} edit={()=>editDocumentInPlace(d)} del={()=>remove('documents',d.id)}/>)}</div></section></>}
  {(view==='estimates'||view==='invoices')&&<section className="documentsWorkspace">
    {creatingDocument ? <NewDocumentEditor key={creatingDocument.kind+'-'+creatingDocument.clientId+'-'+creatingDocument.propertyId+'-'+creatingDocument.jobId} organizationId={orgId!} kind={creatingDocument.kind} clients={store.clients} contacts={store.contacts} properties={store.properties} jobs={store.jobs} draftScope={`${orgId}:${userId??'demo'}`} initialClientId={creatingDocument.clientId} initialPropertyId={creatingDocument.propertyId} initialJobId={creatingDocument.jobId} saving={busy} onCancel={()=>setCreatingDocument(null)} onSave={saveNewDocument} onSend={sendNewDocument} onConnectEmail={()=>void businessEmailAction(true)} emailAvailable={configured&&(gmailConnected??false)} workspaceConnected={configured} onSaved={openSavedDocument}/> : documentInEditor&&store.documents.find(d=>d.id===documentInEditor&&d.kind===(view==='estimates'?'estimate':'invoice')) ? <>
      <div className="documentWorkspaceHeader"><button className="back" onClick={()=>{setDocumentInEditor(null);if(configured&&orgId)void refresh(orgId)}}><ArrowLeft size={17}/> All {view}</button>{store.documents.some(d=>d.id===documentInEditor)&&<button type="button" className="hqCustomerDelete" onClick={()=>void remove('documents',documentInEditor)}><Trash2 size={16}/> Delete {view==='estimates'?'estimate':'invoice'}</button>}{store.documents.find(d=>d.id===documentInEditor)?.status==='draft'&&<button className="outline" onClick={()=>openForm('document',store.documents.find(d=>d.id===documentInEditor))}><Pencil size={16}/> Edit recipient / document record</button>}</div>
      <BillingStudio key={documentInEditor} organizationId={orgId!} documents={store.documents} clients={linkedStore.clients} properties={store.properties} selectedDocumentId={documentInEditor} hideSelector onConnectEmail={configured?()=>void businessEmailAction(true):undefined} onCreateJob={prepareJobFromEstimate} onDemoConvert={demoConvertEstimate} onUpdated={async(id,patch)=>{if(configured&&orgId)await refresh(orgId);else setStore(prev=>({...prev,documents:prev.documents.map(d=>d.id===id?{...d,...patch}:d)}))}} onConverted={(id)=>{if(allRecords.documents.some(d=>d.id===id&&d.archived_at)){setError('This invoice is in Deleted records. Restore it to open it.');return;}setView('invoices');setDocumentInEditor(id);if(orgId)void refresh(orgId)}}/>
    </> : <BillingDocumentList kind={view==='estimates'?'estimate':'invoice'} store={linkedStore} create={()=>newDocument(view==='estimates'?'estimate':'invoice')} open={editDocumentInPlace} del={(id)=>remove('documents',id)}/>}
  </section>}
  {view==='jobs'&&<section className="panel"><div className="panelHead"><h3>All jobs</h3><button className="primary" onClick={()=>newJobOnDate(localToday())}><Plus size={16}/> Schedule work</button></div><div className="hqJobFilters"><label>Find work<input type="search" placeholder="Customer, job or address" value={jobQuery} onChange={e=>setJobQuery(e.target.value)}/></label><label>Show<select value={jobFilter} onChange={e=>setJobFilter(e.target.value)}><option value="open">Open jobs</option><option value="all">All jobs</option><option value="done">Completed / closed</option>{statuses.filter(s=>!['complete','invoiced','closed'].includes(s)).map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select></label><span className="muted">{filteredJobs.length} of {store.jobs.length} jobs</span></div>{filteredJobs.map(j=><JobRow key={j.id} job={j} store={linkedStore} edit={()=>openForm('job',j)} measure={()=>{setMeasurementJob(j.id);navigate('measurements')}} del={()=>remove('jobs',j.id)}/>)}{!filteredJobs.length&&<Empty text={store.jobs.length?'No jobs match these filters.':'Start by adding a customer, then create a job.'}/>}</section>}
  </main>
  <nav className="mobileTabBar hasMessaging" aria-label="Quick navigation">
   <button className={view==='dashboard'?'active':''} onClick={()=>navigate('dashboard')}><LayoutDashboard size={18}/><span>Home</span></button>
   <button className={view==='calendar'?'active':''} onClick={()=>navigate('calendar')}><CalendarDays size={18}/><span>Schedule</span></button>
   <button className={view==='clients'?'active':''} onClick={()=>navigate('clients')}><Users size={18}/><span>Customers</span></button>
   <button className={view==='jobs'?'active':''} onClick={()=>navigate('jobs')}><BriefcaseBusiness size={18}/><span>Jobs</span></button>
   <button className={view==='messages'?'active':''} onClick={()=>navigate('messages')}><MessageSquare size={18}/><span>Messages</span></button>
   <button className={['more','inquiries','estimates','invoices','materials','hours','measurements','suppliers','payroll','reports','jobmap','deleted'].includes(view)?'active':''} onClick={()=>navigate('more')}><MoreHorizontal size={18}/><span>Tools</span></button>
  </nav>
  {pendingDelete&&<DeleteRecordDialog entry={pendingDelete} busy={trashBusy} error={trashError} onCancel={()=>setPendingDelete(null)} onDelete={()=>void changeTrash(pendingDelete,false)}/>}
  {modal&&<div className="modalBackdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setModal(null)}}><div className="modal" role="dialog" aria-modal="true" aria-label={(editing?'Edit ':'Add ')+modal}><div className="modalHeader"><div><span className="eyebrow">JUST THE GUY HQ</span><h2>{editing?'Edit':'Add'} {modal}</h2></div><button className="iconBtn" disabled={busy} onClick={()=>setModal(null)} aria-label="Close"><X/></button></div><form className="modalBody" onSubmit={saveForm}>{modal==='client'&&<><Field label="Customer / HOA name *" name="name" form={form} setForm={setForm} required/><Field label="Customer type" name="type" form={form} setForm={setForm} options={['residential','hoa','commercial','contractor']}/><Field label="Phone" name="phone" form={form} setForm={setForm}/>{!editing&&<><Field label="Email (optional)" name="contact_email" form={form} setForm={setForm} type="email"/>{form.contact_email&&<Field label="Contact name (optional)" name="contact_name" form={form} setForm={setForm} placeholder="Defaults to customer name"/>}<section aria-label="First property (optional)" style={{display:'grid',gap:'10px',padding:'12px',border:'1px solid #dbe5ed',borderRadius:'12px'}}><strong>First property (optional)</strong><p className="muted" style={{margin:0}}>Add their first service address now, or add one or more properties from the customer profile later.</p><Field label="Property label (optional)" name="first_property_label" form={form} setForm={setForm} placeholder="Main house"/><Field label="Street address (optional)" name="first_property_street" form={form} setForm={setForm}/><div className="formGrid"><Field label="City (optional)" name="first_property_city" form={form} setForm={setForm}/><Field label="State (defaults to MI)" name="first_property_state" form={form} setForm={setForm} placeholder="MI"/></div><Field label="ZIP code (optional)" name="first_property_zip" form={form} setForm={setForm}/></section></>}<Field label="Notes" name="notes" form={form} setForm={setForm} multi/></>}{modal==='contact'&&<><CustomerSelect store={linkedStore} form={form} setForm={setForm}/><Field label="Contact name *" name="name" form={form} setForm={setForm} required/><Field label="Contact role" name="role" form={form} setForm={setForm} options={['primary','estimates','billing','property','other']}/><Field label="Email" name="email" form={form} setForm={setForm} type="email"/><Field label="Phone" name="phone" form={form} setForm={setForm}/></>}{modal==='property'&&<><CustomerSelect store={linkedStore} form={form} setForm={setForm}/><Field label="Property label *" name="label" form={form} setForm={setForm} required placeholder="Building A / Main house"/><Field label="Street address *" name="address_line1" form={form} setForm={setForm} required/><div className="formGrid"><Field label="City *" name="city" form={form} setForm={setForm} required/><Field label="State" name="state" form={form} setForm={setForm}/></div><Field label="ZIP code" name="postal_code" form={form} setForm={setForm}/><Field label="Notes" name="notes" form={form} setForm={setForm} multi/>{editing&&orgId&&<PropertyPhotos key={'property-photos-'+editing.id} organizationId={orgId} propertyId={editing.id}/>}</>}{modal==='job'&&<>{editing&&'scheduled_date' in editing&&<section className="hqJobBilling"><strong>Job estimates & invoices</strong><p className="muted">Open an existing document or prepare a new draft using the saved job details. Save any changes to the job first.</p>{store.documents.filter(d=>d.job_id===editing.id||Boolean((editing as Job).source_estimate_id&&(d.id===(editing as Job).source_estimate_id||d.source_estimate_id===(editing as Job).source_estimate_id))).map(d=><button type="button" className="outline hqMatchButton" key={d.id} onClick={()=>{setModal(null);editDocumentInPlace(d)}}>{d.number} · {pretty(d.status)} · ${Number(d.amount).toFixed(2)}</button>)}<div className="cardActions"><button type="button" className="outline" onClick={()=>newDocument('estimate',editing.client_id,editing.property_id||'',editing.id)}>Prepare estimate</button><button type="button" className="outline" onClick={()=>newDocument('invoice',editing.client_id,editing.property_id||'',editing.id)}>Prepare invoice</button></div></section>}{editing&&'scheduled_date' in editing&&orgId&&<><JobChecklist key={editing.id} organizationId={orgId} jobId={editing.id}/><JobFiles key={"files-"+editing.id} organizationId={orgId} jobId={editing.id}/></>}{form.calendar_intake&&<label>Customer type<select value={form.new_customer?'new':'existing'} onChange={e=>setForm(f=>({...f,new_customer:e.target.value==='new'?'yes':'',property_id:''}))}><option value="existing" disabled={!store.clients.length}>Existing customer</option><option value="new">New customer</option></select></label>}{form.new_customer?<><Field label="Customer name" name="customer_name" form={form} setForm={setForm} required/><Field label="Phone number" name="customer_phone" form={form} setForm={setForm} type="tel" required/></>:<><CustomerSearch store={editing&&'client_id' in editing?{...store,clients:linkedStore.clients.filter(c=>!c.archived_at||c.id===editing.client_id)}:store} customerId={form.client_id||''} onSelect={clientId=>{const properties=store.properties.filter(p=>p.client_id===clientId);setForm(f=>({...f,client_id:clientId,property_id:properties.length===1?properties[0].id:''}))}}/><label>Property (optional)<select value={form.property_id||''} onChange={e=>setForm(f=>({...f,property_id:e.target.value}))}><option value="">No property selected</option>{form.calendar_intake&&<option value="new">Add new service address</option> }{store.properties.filter(p=>p.client_id===form.client_id).map(p=><option value={p.id} key={p.id}>{p.label} — {p.address_line1}</option>)}</select></label></>}{(form.new_customer||form.property_id==='new')&&<><Field label="Street address" name="service_street" form={form} setForm={setForm} required/><div className="formGrid"><Field label="City (Michigan)" name="service_city" form={form} setForm={setForm} required/><Field label="ZIP code (optional)" name="service_zip" form={form} setForm={setForm}/></div></>}<Field label="Job name *" name="title" form={form} setForm={setForm} required placeholder="Install 6-inch seamless gutters"/><Field label="Status" name="status" form={form} setForm={setForm} options={[...statuses]}/><Field label="Scheduled date" name="scheduled_date" form={form} setForm={setForm} type="date" required={Boolean(form.calendar_intake)}/><div className="formGrid"><Field label="Start time (optional)" name="scheduled_start" form={form} setForm={setForm} type="time"/><Field label="End time (optional)" name="scheduled_end" form={form} setForm={setForm} type="time"/></div>{conflicts.length>0&&<div className="hqCaution" role="status"><strong>Check the schedule</strong><p>{conflicts.map(j=>j.title+' ('+j.scheduled_start?.slice(0,5)+')').join('; ')} overlaps this time. Parallel crews may make this fine; confirm before saving.</p></div>}<details className="jobExtraDetails"><summary>Additional job details</summary><Field label="Lead source (Facebook, Google, referral, etc.)" name="lead_source" form={form} setForm={setForm}/><Field label="Contact method (phone, website, email...)" name="contact_method" form={form} setForm={setForm}/><Field label="Sold by" name="salesperson" form={form} setForm={setForm}/><Field label="Subcontractor / contractor" name="subcontractor" form={form} setForm={setForm}/><Field label="Subcontract direction" name="subcontract_direction" form={form} setForm={setForm} options={['','outbound','inbound']}/></details><Field label="Notes" name="notes" form={form} setForm={setForm} multi/>{store.properties.find(p=>p.id===form.property_id)&&<div className="mapLinks">{["Google Maps","Apple Maps"].map((provider,i)=>{const p=store.properties.find(p=>p.id===form.property_id)!;const address=[p.address_line1,p.city,p.state,p.postal_code].join(", ");return <a key={provider} target="_blank" rel="noopener noreferrer" href={(i===0?"https://www.google.com/maps/search/?api=1&query=":"https://maps.apple.com/?q=")+encodeURIComponent(address)}>{provider} ↗</a>})}</div>}</>}{modal==='document'&&<><CustomerSelect store={linkedStore} form={form} setForm={setForm} marked onChange={()=>setForm(f=>({...f,recipient_contact_id:'',recipient_email:'',job_id:''}))}/><label>Property<OptionalMark/><select value={form.property_id||''} onChange={e=>setForm(f=>({...f,property_id:e.target.value,job_id:''}))}><option value="">No property selected</option>{store.properties.filter(p=>p.client_id===form.client_id).map(p=><option key={p.id} value={p.id}>{p.label} — {p.address_line1}</option>)}</select></label><label>Related job<OptionalMark/><select value={form.job_id||''} onChange={e=>setForm(f=>({...f,job_id:e.target.value}))}><option value="">No job selected</option>{allRecords.jobs.filter(j=>(!j.archived_at||j.id===form.job_id)&&j.client_id===form.client_id&&(!form.property_id||j.property_id===form.property_id)).map(j=><option value={j.id} key={j.id}>{j.title}{j.archived_at?' (deleted)':''}</option>)}</select></label>{!editing&&<Field label="Document type" mark="required" name="kind" form={form} setForm={setForm} options={['estimate','invoice']}/>}<Field label="Estimate/invoice number" mark="required" name="number" form={form} setForm={setForm} required/><Field label="Description" mark="required" name="title" form={form} setForm={setForm} required/><p className="muted">Itemized totals are entered and calculated after creating the document.</p>{!editing&&<Field label="Starting amount ($)" mark="optional" name="amount" type="number" form={form} setForm={setForm}/>}<Field label="Status" mark="optional" name="status" form={form} setForm={setForm} options={['draft','sent','approved','declined','paid','void']}/><Field label="Send-to email" mark="required" name="recipient_email" form={form} setForm={(next)=>setForm(prev=>({...typeof next==='function'?next(prev):next,recipient_contact_id:''}))} type="email"/><div className="cardActions">{store.contacts.filter(k=>k.client_id===form.client_id&&k.email).map(k=><button key={k.id} type="button" className="outline" onClick={()=>setForm(f=>({...f,recipient_contact_id:k.id,recipient_email:k.email||''}))}>Use {k.name} ({pretty(k.role)})</button>)}</div><Field label="Notes / scope" mark="optional" name="notes" form={form} setForm={setForm} multi/><p className="muted">Saving does not send an email. Review the PDF in the editor and send directly only when you are ready.</p></>}{error&&<div className="error">{error}</div>}{potentialCustomers.length>0&&<div className="hqCaution" role="status"><strong>Possible existing customer</strong><p>Reuse their record instead of entering the information again.</p>{potentialCustomers.map(({client,reasons})=><button className="outline hqMatchButton" type="button" key={client.id} onClick={()=>useExistingCustomer(client.id)}>{client.name} · {reasons.join(', ')} — use existing</button>)}</div>}<div className="modalFooter">{editing&&modal==='job'&&<button type="button" className="hqCustomerDelete" disabled={busy} onClick={()=>void remove('jobs',editing.id)}><Trash2 size={16}/> Delete job</button>}<button type="button" className="outline" onClick={()=>setModal(null)}>Cancel</button><button className="primary" disabled={busy}>{busy?'Saving…':'Save '+modal}</button></div></form></div></div>}
 </div>;
}
function localToday(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function formatDay(date:string){return new Date(date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});}
function shiftMonth(value:string,by:number){const [year,month]=value.split('-').map(Number);const d=new Date(year,month-1+by,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;}
function monthTitle(value:string){return new Date(value+'-01T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'});}
function calendarCells(value:string){const [year,month]=value.split('-').map(Number);const offset=new Date(year,month-1,1).getDay();const total=new Date(year,month,0).getDate();const cells:Array<string|null>=Array(offset).fill(null);for(let day=1;day<=total;day++)cells.push(`${value}-${String(day).padStart(2,'0')}`);while(cells.length%7)cells.push(null);return cells;}
function jobLocation(job:Job,store:Store){const property=store.properties.find(p=>p.id===job.property_id);return property?`${property.address_line1}, ${property.city}, ${property.state}`:'Location not set — select a property';}
function ScheduleRow({job,store,onClick}:{job:Job;store:Store;onClick:()=>void}){const p=store.properties.find(p=>p.id===job.property_id);const addr=p?[p.address_line1,p.city,p.state,p.postal_code].filter(Boolean).join(', '):null;return <div className="scheduleRow" role="button" tabIndex={0} onClick={onClick} onKeyDown={e=>{if(e.key==='Enter')onClick()}}><div className="scheduleIcon"><CalendarDays size={17}/></div><div className="scheduleMain"><strong>{store.clients.find(c=>c.id===job.client_id)?.name||'Unknown customer'}</strong><span>{job.title}{job.scheduled_start?' · '+job.scheduled_start.slice(0,5)+(job.scheduled_end?'–'+job.scheduled_end.slice(0,5):''):''}</span><small><MapPin size={13}/>{jobLocation(job,store)}</small>{addr&&<span className="mapLinks"><a href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(addr)} target="_blank" rel="noopener noreferrer" onClick={e=>e.stopPropagation()}>Google Maps ↗</a><a href={'https://maps.apple.com/?q='+encodeURIComponent(addr)} target="_blank" rel="noopener noreferrer" onClick={e=>e.stopPropagation()}>Apple Maps ↗</a></span>}</div><ChevronRight size={17}/></div>}
function Stat({icon,label,value}:{icon:React.ReactNode;label:string;value:number|string}){return <div className="stat"><div className="statIcon">{icon}</div><span>{label}</span><strong>{value}</strong></div>}
function Empty({text}:{text:string}){return <div className="empty"><CheckCircle2 size={25}/><p>{text}</p></div>}
function JobRow({job,store,edit,del,measure}:{job:Job;store:Store;edit:()=>void;del:()=>void;measure?:()=>void}){const property=store.properties.find(p=>p.id===job.property_id);return <div className="listRow jobRow"><div className="rowIcon"><BriefcaseBusiness size={18}/></div><div className="rowMain"><strong>{job.title}</strong><small>{store.clients.find(c=>c.id===job.client_id)?.name||'Unknown customer'}{property?' · '+property.label:''}{job.scheduled_date?' · '+job.scheduled_date:''}</small></div><span className="pill">{pretty(job.status)}</span><button className="outline" onClick={measure} disabled={!measure}>Measurements</button><button className="iconBtn" title="Edit job" onClick={edit}><Pencil size={16}/></button><button className="iconBtn" title="Delete job" aria-label={'Delete job '+job.title} onClick={del}><Trash2 size={16}/></button></div>}
function Field({label,name,form,setForm,required=false,multi=false,options,type='text',placeholder='',mark}:{label:string;name:string;form:Record<string,string>;setForm:React.Dispatch<React.SetStateAction<Record<string,string>>>;required?:boolean;multi?:boolean;options?:string[];type?:string;placeholder?:string;mark?:'required'|'optional'}){return <label>{label}{mark==='required'?<RequiredMark/>:mark==='optional'?<OptionalMark/>:null}{multi?<textarea rows={3} value={form[name]||''} onChange={e=>setForm(f=>({...f,[name]:e.target.value}))}/>:options?<select value={form[name]||options[0]} onChange={e=>setForm(f=>({...f,[name]:e.target.value}))}>{options.map(o=><option key={o} value={o}>{pretty(o)}</option>)}</select>:<input type={type} required={required} placeholder={placeholder} value={form[name]||''} onChange={e=>setForm(f=>({...f,[name]:e.target.value}))}/>}</label>}
function CustomerSelect({store,form,setForm,onChange,autoProperty=false,marked=false}:{store:Store;form:Record<string,string>;setForm:React.Dispatch<React.SetStateAction<Record<string,string>>>;onChange?:()=>void;autoProperty?:boolean;marked?:boolean}){return <label>Customer{marked?<RequiredMark/>:' *'}<select required value={form.client_id||''} onChange={e=>{const clientId=e.target.value;const properties=store.properties.filter(p=>p.client_id===clientId);setForm(f=>({...f,client_id:clientId,property_id:autoProperty&&properties.length===1?properties[0].id:''}));onChange?.()}}><option value="">Select customer…</option>{store.clients.filter(c=>!c.archived_at||c.id===form.client_id).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}

function BillingDocumentList({kind,store,create,open,del}:{kind:'estimate'|'invoice';store:Store;create:()=>void;open:(doc:Document)=>void;del:(id:string)=>void}){const [query,setQuery]=useState('');const [status,setStatus]=useState('all');const [from,setFrom]=useState('');const [to,setTo]=useState('');const docs=store.documents.filter(d=>d.kind===kind);const filtered=docs.filter(d=>{const client=store.clients.find(c=>c.id===d.client_id);const property=store.properties.find(p=>p.id===d.property_id);const q=query.trim().toLowerCase();return (!q||[d.number,d.title,client?.name,property?.address_line1,property?.city].some(v=>String(v||'').toLowerCase().includes(q)))&&(status==='all'||d.status===status)&&(!from||(d.issue_date||d.created_at||'').slice(0,10)>=from)&&(!to||(d.issue_date||d.created_at||'').slice(0,10)<=to)});const count=(s:string)=>docs.filter(d=>d.status===s).length;const amount=(rows:Document[])=>rows.reduce((sum,d)=>sum+Number(d.amount||0),0);return <section className="panel"><div className="panelHead"><div><h3>{kind==='estimate'?'Estimates':'Invoices'}</h3><p className="muted">Search, filter by status and date, then open a document to review or print.</p></div><button className="primary" onClick={create}><Plus size={16}/> New {kind}</button></div><div className="stats statsThree"><Stat icon={kind==='estimate'?<FileText/>:<Receipt/>} label="Drafts" value={count('draft')}/><Stat icon={<CheckCircle2/>} label={kind==='estimate'?'Approved':'Paid'} value={count(kind==='estimate'?'approved':'paid')}/><Stat icon={<Receipt/>} label={kind==='estimate'?'Active pending value':'Active unpaid total'} value={'$'+amount(docs.filter(d=>kind==='estimate'?['draft','sent'].includes(d.status):!['paid','void'].includes(d.status))).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}/></div><div className="billingGrid"><label>Search customer, address, number, or title<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search documents"/></label><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option>{['draft','sent','approved','declined','paid','void'].map(s=><option key={s} value={s}>{pretty(s)}</option>)}</select></label><label>From issue date<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Through issue date<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div><div className="billingDocumentList">{filtered.map(d=><DocumentRow key={d.id} doc={d} store={store} edit={()=>open(d)} del={()=>del(d.id)}/>)}{!filtered.length&&<Empty text={docs.length?'No documents match these filters.':'No documents yet. Create your first draft.'}/>}</div></section>}
function DocumentRow({doc,store,edit,del}:{doc:Document;store:Store;edit:()=>void;del:()=>void}){const client=store.clients.find(c=>c.id===doc.client_id);const property=store.properties.find(p=>p.id===doc.property_id);return <div className="listRow jobRow"><div className="rowIcon">{doc.kind==='estimate'?<FileText size={18}/>:<Receipt size={18}/>}</div><div className="rowMain"><strong>{doc.number} · {doc.title}</strong><small>{client?.name||'Unknown'}{property?' · '+property.label:''} · To: {doc.recipient_email||'No email'} · ${Number(doc.amount).toFixed(2)}</small></div><span className="pill">{pretty(doc.status)}</span><button className="docMail" type="button" title="Open the document in HQ to send it directly" onClick={edit}>Send in HQ</button><button className="iconBtn" title={'Delete '+doc.kind} aria-label={'Delete '+doc.kind+' '+doc.number} onClick={del}><Trash2 size={16}/></button></div>}
