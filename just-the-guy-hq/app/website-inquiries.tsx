'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import {Inbox,Globe,Search,UserPlus,Link as LinkIcon,CheckCircle2,RefreshCw} from 'lucide-react';
import type {Client,Contact,Store} from '../lib/data';
import {type WebsiteInquiry,type InquiryContact,validateInquiryContact,makeDemoInquiry,inquiryMatch,demoCustomerForInquiry,inquiryStorageKey,normalizeInquiryPhone,normalizeInquiryEmail} from '../lib/website-inquiries';
const db=process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY):null;
const emptyForm=()=>({firstName:'',lastName:'',email:'',phone:'',serviceAddress:'',message:'',submittedAt:''});
type LinkResult={clientId:string;customer?:Client;contact?:Contact};
export default function WebsiteInquiries({organizationId,store,onOpenCustomer,onLinkCustomer}:{organizationId:string;store:Store;onOpenCustomer:(id:string)=>void;onLinkCustomer?:(result:LinkResult)=>void|Promise<void>}){
 const demo=!db||organizationId==='demo';
 const storageKey=inquiryStorageKey(organizationId);
 const [rows,setRows]=useState<WebsiteInquiry[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [query,setQuery]=useState(''),[filter,setFilter]=useState<'all'|'new'|'reviewed'|'linked'|'closed'>('all'),[sampleOpen,setSampleOpen]=useState(false),[form,setForm]=useState<InquiryContact>(emptyForm),[linkSelection,setLinkSelection]=useState<Record<string,string>>({});
 const [lastDemo,setLastDemo]=useState<{contact:InquiryContact;externalId:string}|null>(null);
 const load=useCallback(async()=>{
  setError('');
  if(demo){try{setRows(JSON.parse(localStorage.getItem(storageKey)||'[]'));setLoaded(true);}catch{setError('Could not load saved synthetic inquiries.');setLoaded(true);}return;}
  const {data,error}=await db!.from('website_inquiries').select('*').eq('organization_id',organizationId).order('received_at',{ascending:false}).limit(300);
  if(error){setError('Website intake database is not available in this workspace yet. The staged migration and provider connection are required.');setLoaded(false);return;}
  setRows(data||[]);setLoaded(true);
 },[demo,organizationId,storageKey]);
 useEffect(()=>{void load()},[load]);
 useEffect(()=>{if(demo)return;const timer=window.setInterval(()=>void load(),60000);return()=>window.clearInterval(timer)},[demo,load]);
 const persist=(next:WebsiteInquiry[])=>{localStorage.setItem(storageKey,JSON.stringify(next));setRows(next)};
 const visible=useMemo(()=>rows.filter(i=>(filter==='all'||i.status===filter)&&[i.first_name,i.last_name,i.email,i.phone,i.service_address,i.message,i.source].join(' ').toLowerCase().includes(query.trim().toLowerCase())),[rows,filter,query]);
 const newCount=rows.filter(i=>i.status==='new').length;
 const set=(name:keyof InquiryContact,value:string)=>setForm(prev=>({...prev,[name]:value}));
 function simulate(e?:React.FormEvent,retry=false){
  e?.preventDefault();setError('');setNotice('');
  try{
   const contact=retry&&lastDemo?lastDemo.contact:validateInquiryContact({...form,submittedAt:new Date().toISOString()});
   const externalId=retry&&lastDemo?lastDemo.externalId:crypto.randomUUID();
   const result=makeDemoInquiry(store,contact,externalId,rows,organizationId);
   if(!result.duplicate)persist([result.inquiry,...rows]);
   setLastDemo({contact,externalId});setNotice(result.duplicate?'Repeated submission ignored; no duplicate inquiry was added.':'Synthetic website inquiry received in HQ. Nothing was sent.');
   if(!retry){setForm(emptyForm());setSampleOpen(false);}
  }catch(e){setError(e instanceof Error?e.message:'Unable to simulate inquiry.')}
 }
 async function status(row:WebsiteInquiry,newStatus:'new'|'reviewed'|'closed'){
  if(busy)return;setBusy(true);setError('');setNotice('');
  try{
   if(demo)persist(rows.map(i=>i.id===row.id?{...i,status:i.linked_client_id&&newStatus!=='closed'?'linked':newStatus}:i));
   else{const {error}=await db!.rpc('hq_set_website_inquiry_status',{org:organizationId,inquiry_id:row.id,new_status:newStatus});if(error)throw Error(error.message);await load();}
  }catch(e){setError(e instanceof Error?e.message:'Could not update inquiry.')}finally{setBusy(false);}
 }
 async function link(row:WebsiteInquiry,clientId:string|null,createCustomer:boolean){
  if(busy)return;if(!createCustomer&&!clientId){setError('Choose a customer to link.');return;}setBusy(true);setError('');setNotice('');
  try{
   if(demo){
    const result:LinkResult=createCustomer?demoCustomerForInquiry(store,row):{clientId:clientId!};
    if(!createCustomer&&!store.clients.some(c=>c.id===clientId))throw Error('Choose an existing customer.');
    if(!onLinkCustomer&&createCustomer)throw Error('Customer creation is not connected in this preview.');
    await onLinkCustomer?.(result);
    persist(rows.map(i=>i.id===row.id?{...i,linked_client_id:result.clientId,status:'linked'}:i));setNotice('Inquiry linked. Nothing was sent.');
   }else{
    const {data,error}=await db!.rpc('hq_link_website_inquiry',{org:organizationId,inquiry_id:row.id,client_id:clientId,create_customer:createCustomer});
    if(error||!data)throw Error(error?.message||'Could not link customer.');
    await onLinkCustomer?.({clientId:data});await load();setNotice('Inquiry linked. Nothing was sent.');
   }
  }catch(e){setError(e instanceof Error?e.message:'Could not link inquiry.')}finally{setBusy(false);}
 }
 return <section className="panel" aria-label="Website inquiries" style={{padding:20}}>
  <div className="panelHead"><div><span className="eyebrow"><Globe size={15}/> WEBSITE LEADS</span><h2 style={{margin:'5px 0'}}>Website inquiries</h2><p className="muted">Contact-form submissions, customer review, and next steps in one place. No automatic customer messages.</p></div><button type="button" className="outline" onClick={()=>void load()} disabled={busy} aria-label="Refresh website inquiries"><RefreshCw size={15}/> Refresh</button></div>
  {demo?<div className="hqCaution" role="status"><strong>Demo only · public website not connected</strong><p>Simulate a submission with invented details below. The live contact form will continue sending its usual email until its provider integration is authorized and configured.</p><div className="cardActions"><button type="button" className="primary" onClick={()=>{setSampleOpen(!sampleOpen);setError('')}}>{sampleOpen?'Close synthetic form':'Simulate website inquiry'}</button>{lastDemo&&<button type="button" className="outline" onClick={()=>simulate(undefined,true)}>Retry last submission</button>}</div></div>:<p className="muted">This inbox receives configured website webhooks; the provider connection must be enabled separately. Refresh to check for new submissions.</p>}
  {demo&&sampleOpen&&<form onSubmit={e=>simulate(e)} style={{display:'grid',gap:12,border:'1px solid #dce6ee',borderRadius:12,padding:16,marginTop:16}}>
    <strong>Synthetic contact-form submission</strong><p className="muted">All five fields are required. Use only fictional customer information.</p>
    <div className="formGrid"><label>Full name<input required value={form.firstName} onChange={e=>set('firstName',e.target.value)} maxLength={100} autoComplete="off"/></label><label>Email<input required type="email" value={form.email} onChange={e=>set('email',e.target.value)} maxLength={320}/></label><label>Phone number<input required type="tel" value={form.phone} onChange={e=>set('phone',e.target.value)} maxLength={50}/></label><label>Service address<input required value={form.serviceAddress} onChange={e=>set('serviceAddress',e.target.value)} maxLength={300} placeholder="Street, city, state, ZIP"/></label></div>
    <label>Description of work<textarea required rows={4} maxLength={5000} value={form.message} onChange={e=>set('message',e.target.value)} /></label><button className="primary" type="submit">Receive synthetic inquiry</button>
  </form>}
  {error&&<div className="error" role="alert">{error}</div>}{notice&&<div className="success" role="status"><CheckCircle2 size={15}/> {notice}</div>}
  <div className="stats statsThree" style={{marginTop:16}}><div className="stat"><span>New</span><strong>{newCount}</strong></div><div className="stat"><span>Linked</span><strong>{rows.filter(i=>i.linked_client_id).length}</strong></div><div className="stat"><span>Received</span><strong>{rows.length}</strong></div></div>
  <div className="billingGrid" style={{margin:'16px 0'}}><label><Search size={15}/> Search inquiries<input type="search" placeholder="Name, phone, email, address or description" value={query} onChange={e=>setQuery(e.target.value)}/></label><label>Status<select value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}>{['all','new','reviewed','linked','closed'].map(v=><option key={v} value={v}>{v[0].toUpperCase()+v.slice(1)}</option>)}</select></label></div>
  {!visible.length?<div className="empty"><Inbox size={24}/><p>{loaded?'No matching inquiries yet.':'Inquiry inbox is loading or not configured.'}</p></div>:<div style={{display:'grid',gap:12}}>
   {visible.map(row=>{const matches=inquiryMatch(store,row),linked=store.clients.find(c=>c.id===row.linked_client_id),repeatCount=rows.filter(i=>i.id!==row.id&&((row.email&&normalizeInquiryEmail(i.email)===normalizeInquiryEmail(row.email))||(row.phone&&normalizeInquiryPhone(i.phone)===normalizeInquiryPhone(row.phone)))).length;return <article key={row.id} className="recordCard" aria-label={`Inquiry from ${row.first_name} ${row.last_name}`} style={{display:'grid',gap:8,overflowWrap:'anywhere',minWidth:0}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:10,flexWrap:'wrap'}}><div><span className="miniLabel">{row.source==='demo'?'SYNTHETIC WEBSITE INQUIRY':'WEBSITE CONTACT FORM'}</span><h3 style={{margin:'5px 0'}}>{row.first_name} {row.last_name}</h3><p className="muted">{new Date(row.received_at).toLocaleString()}{repeatCount?(' · '+repeatCount+' other submission(s) from the same contact'):''}</p></div><span className="pill">{row.status}</span></div><p>{row.email&&<span>{row.email}</span>}{row.email&&row.phone?' · ':''}{row.phone&&<span>{row.phone}</span>}</p><div><strong>Service address</strong><div>{row.service_address||'Not provided on this older inquiry'}</div></div><strong>Description of work</strong><p style={{whiteSpace:'pre-wrap',background:'#f2f7fa',padding:12,borderRadius:9,margin:'2px 0'}}>{row.message}</p>
   {row.linked_client_id?<div className="cardActions"><button type="button" className="outline" onClick={()=>onOpenCustomer(row.linked_client_id!)}><LinkIcon size={15}/> Open {linked?.name||'linked customer'}</button></div>:<>
    {matches.length>0?<div className="hqCaution"><strong>{matches.length===1?'Possible existing customer':'Multiple possible matches'}</strong><p>Review the submitted contact details; an email/phone match is not identity verification.</p>{matches.map(c=><div key={c.id} className="cardActions"><button type="button" className="outline" onClick={()=>onOpenCustomer(c.id)}>Open {c.name}</button><button type="button" className="outline" disabled={busy} onClick={()=>void link(row,c.id,false)}>Link {c.name}</button></div>)}</div>:<span className="muted">No matching CRM contact found.</span>}
    <div className="cardActions">{!matches.length&&<button className="primary" type="button" disabled={busy} onClick={()=>void link(row,null,true)}><UserPlus size={15}/> Create customer</button>}</div>
    <label>Or link another existing customer<select value={linkSelection[row.id]||''} onChange={e=>setLinkSelection(p=>({...p,[row.id]:e.target.value}))}><option value="">Choose customer…</option>{store.clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><div className="cardActions"><button type="button" className="outline" disabled={busy||!linkSelection[row.id]} onClick={()=>void link(row,linkSelection[row.id],false)}>Link selected customer</button></div>
   </>}
   <div className="cardActions">{row.status==='new'&&<button className="outline" type="button" disabled={busy} onClick={()=>void status(row,'reviewed')}>Mark reviewed</button>}{row.status==='closed'?<button type="button" className="outline" disabled={busy} onClick={()=>void status(row,'new')}>Reopen inquiry</button>:<button type="button" className="outline" disabled={busy} onClick={()=>void status(row,'closed')}>Close inquiry</button>}</div>
   </article>})}
  </div>}
 </section>;
}
