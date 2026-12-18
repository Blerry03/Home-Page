'use client';
import {useEffect,useRef,useState} from 'react';
import {Search,CheckCircle2} from 'lucide-react';
import type {Store} from '../lib/data';
import {filterCustomers} from '../lib/crm-intake';

export default function CustomerSearch({store,customerId,onSelect}:{store:Store;customerId:string;onSelect:(id:string)=>void}){
 const selected=store.clients.find(c=>c.id===customerId);
 const [query,setQuery]=useState(selected?.name||'');
 const [expanded,setExpanded]=useState(false);
 const input=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(selected){setQuery(selected.name);setExpanded(false)}},[selected?.id,selected?.name]);
 useEffect(()=>{input.current?.setCustomValidity(query&&!selected?'Choose a customer from the results.':'');},[query,selected]);
 const matches=filterCustomers(store,query);
 const visible=expanded&&!selected&&query.trim().length>0;
 return <div style={{position:'relative',minWidth:0}}>
  <label>Customer *
   <span style={{display:'flex',alignItems:'center',gap:'8px'}}><Search size={18} aria-hidden="true"/><input ref={input} aria-label="Search existing customers" autoComplete="off" required value={query} placeholder="Type a name, address, or phone" onFocus={()=>setExpanded(true)} onChange={e=>{setQuery(e.target.value);setExpanded(true);if(customerId)onSelect('')}} onKeyDown={e=>{if(e.key==='Escape')setExpanded(false);if(e.key==='Enter'&&visible&&matches.length===1){e.preventDefault();onSelect(matches[0].id);setExpanded(false)}}}/></span>
  </label>
  {selected&&<p role="status" className="muted" style={{display:'flex',gap:'6px',alignItems:'center',margin:'5px 0 0'}}><CheckCircle2 size={15}/> Selected: {selected.name}</p>}
  {visible&&<div aria-label="Matching customers" style={{display:'grid',gap:'6px',maxHeight:'220px',overflowY:'auto',padding:'6px 2px'}}>
   {matches.slice(0,50).map(c=>{const property=store.properties.find(p=>p.client_id===c.id);return <button type="button" className="outline" key={c.id} style={{display:'grid',textAlign:'left',justifyContent:'stretch',gap:'3px',minHeight:'44px'}} onClick={()=>{onSelect(c.id);setQuery(c.name);setExpanded(false)}}><strong>{c.name}</strong>{(c.phone||property)&&<small className="muted">{[c.phone,property?.address_line1,property?.city].filter(Boolean).join(' · ')}</small>}</button>})}
   {!matches.length&&<p className="muted" role="status">No matching customers. Try another name, phone number, or address.</p>}
   {matches.length>50&&<p className="muted">Showing first 50 matches. Type more to narrow the search.</p>}
  </div>}
  {!selected&&!visible&&<small className="muted">Start typing to find an existing customer.</small>}
 </div>
}
