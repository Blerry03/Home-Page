'use client';
import {useMemo,useState} from 'react';
import {Search,X,Users,BriefcaseBusiness,FileText,Receipt} from 'lucide-react';
import type {Store,Job,Document} from '../lib/data';
import {jobMatches,searchText} from '../lib/dispatch';
export default function GlobalSearch({store,openCustomer,openJob,openDocument}:{store:Store;openCustomer:(id:string)=>void;openJob:(job:Job)=>void;openDocument:(doc:Document)=>void}){
 const [query,setQuery]=useState('');
 const results=useMemo(()=>{
  if(!query.trim())return [];
  return [
   ...store.clients.filter(c=>searchText(query,[c.name,c.phone,...store.contacts.filter(k=>k.client_id===c.id).flatMap(k=>[k.name,k.email,k.phone]),...store.properties.filter(p=>p.client_id===c.id).flatMap(p=>[p.address_line1,p.city,p.postal_code])])).slice(0,5).map(c=>({key:c.id,icon:Users,title:c.name,detail:'Customer'+(c.phone?' · '+c.phone:''),open:()=>openCustomer(c.id)})),
   ...store.jobs.filter(j=>jobMatches(j,store,query)).slice(0,5).map(j=>({key:j.id,icon:BriefcaseBusiness,title:j.title,detail:'Job · '+(store.clients.find(c=>c.id===j.client_id)?.name||'Customer')+(j.scheduled_date?' · '+j.scheduled_date:''),open:()=>openJob(j)})),
   ...store.documents.filter(d=>{const c=store.clients.find(c=>c.id===d.client_id);const p=store.properties.find(p=>p.id===d.property_id);return searchText(query,[d.number,d.title,d.recipient_email,c?.name,p?.address_line1,p?.city])}).slice(0,5).map(d=>({key:d.id,icon:d.kind==='estimate'?FileText:Receipt,title:d.number+' · '+d.title,detail:(d.kind==='estimate'?'Estimate':'Invoice')+' · '+(store.clients.find(c=>c.id===d.client_id)?.name||'Customer'),open:()=>openDocument(d)})),
  ];
 },[query,store,openCustomer,openJob,openDocument]);
 return <section className="hqGlobalSearch" aria-label="Search all HQ"><div className="searchWrap"><Search size={19}/><input type="search" aria-label="Search all HQ" placeholder="Find a customer, job, address or invoice…" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button className="iconBtn" aria-label="Clear search" onClick={()=>setQuery('')}><X size={17}/></button>}</div>{query.trim()&&<div className="hqSearchResults"><p className="muted" role="status">{results.length?results.length+' matching records':'No matching records'}</p>{results.map(r=><button key={r.key} onClick={()=>{setQuery('');r.open()}}><span className="rowIcon"><r.icon size={18}/></span><span><strong>{r.title}</strong><small>{r.detail}</small></span></button>)}</div>}</section>
}
