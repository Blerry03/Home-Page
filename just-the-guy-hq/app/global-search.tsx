'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Search,X,Users,BriefcaseBusiness,FileText,Receipt,MapPin,ChevronRight,Command, type LucideIcon} from 'lucide-react';
import type {Store,Job,Document,Property} from '../lib/data';
import {jobMatches,searchText} from '../lib/dispatch';

export type QuickAction={key:string;icon:LucideIcon;title:string;detail:string;keywords:string;open:()=>void};
type Result={key:string;icon:LucideIcon;title:string;detail:string;open:()=>void;group:'Records'|'Quick actions'};
export default function GlobalSearch({store,openCustomer,openProperty,openJob,openDocument,actions}:{store:Store;openCustomer:(id:string)=>void;openProperty:(property:Property)=>void;openJob:(job:Job)=>void;openDocument:(doc:Document)=>void;actions:QuickAction[]}){
 const [query,setQuery]=useState(''),[visible,setVisible]=useState(false),[active,setActive]=useState(-1);
 const wrapper=useRef<HTMLElement>(null),input=useRef<HTMLInputElement>(null),options=useRef<(HTMLButtonElement|null)[]>([]);
 const results=useMemo<Result[]>(()=>{
  const matches=actions.filter(a=>!query.trim()||searchText(query,[a.title,a.detail,a.keywords])).map(a=>({...a,group:'Quick actions' as const}));
  if(!query.trim())return matches;
  return [
   ...store.clients.filter(c=>searchText(query,[c.name,c.phone,...store.contacts.filter(k=>k.client_id===c.id).flatMap(k=>[k.name,k.email,k.phone]),...store.properties.filter(p=>p.client_id===c.id).flatMap(p=>[p.address_line1,p.city,p.postal_code])])).slice(0,5).map(c=>({key:'client:'+c.id,icon:Users,title:c.name,detail:'Customer'+(c.phone?' · '+c.phone:''),open:()=>openCustomer(c.id),group:'Records' as const})),
   ...store.properties.filter(p=>searchText(query,[p.label,p.address_line1,p.city,p.state,p.postal_code,store.clients.find(c=>c.id===p.client_id)?.name])).slice(0,5).map(p=>({key:'property:'+p.id,icon:MapPin,title:p.label,detail:'Property · '+[p.address_line1,p.city].filter(Boolean).join(', '),open:()=>openProperty(p),group:'Records' as const})),
   ...store.jobs.filter(j=>jobMatches(j,store,query)).slice(0,5).map(j=>({key:'job:'+j.id,icon:BriefcaseBusiness,title:j.title,detail:'Job · '+(store.clients.find(c=>c.id===j.client_id)?.name||'Customer')+(j.scheduled_date?' · '+j.scheduled_date:''),open:()=>openJob(j),group:'Records' as const})),
   ...store.documents.filter(d=>{if(d.archived_at)return false;const c=store.clients.find(c=>c.id===d.client_id);const p=store.properties.find(p=>p.id===d.property_id);return searchText(query,[d.number,d.title,d.recipient_email,c?.name,p?.address_line1,p?.city])}).slice(0,5).map(d=>({key:'doc:'+d.id,icon:d.kind==='estimate'?FileText:Receipt,title:d.number+' · '+d.title,detail:(d.kind==='estimate'?'Estimate':'Invoice')+' · '+(store.clients.find(c=>c.id===d.client_id)?.name||'Customer'),open:()=>openDocument(d),group:'Records' as const})),
   ...matches
  ];
 },[query,store,openCustomer,openProperty,openJob,openDocument,actions]);
 const close=()=>{setVisible(false);setActive(-1)};
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('[aria-modal="true"]')){e.preventDefault();setVisible(true);setActive(-1);input.current?.focus();}
  };
  const outside=(e:PointerEvent)=>{if(wrapper.current&&!wrapper.current.contains(e.target as Node)){setVisible(false);setActive(-1)}};
  document.addEventListener('keydown',key);document.addEventListener('pointerdown',outside);
  return()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside)};
 },[]);
 function choose(result:Result){setQuery('');close();input.current?.blur();result.open()}
 function onSearchKey(e:React.KeyboardEvent<HTMLInputElement>){
  if(e.key==='Escape'){e.preventDefault();close();input.current?.blur();return;}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();setVisible(true);const next=results.length?e.key==='ArrowDown'?Math.min(active+1,results.length-1):active<=0?results.length-1:active-1:-1;setActive(next);options.current[next]?.scrollIntoView({block:'nearest'});return;
  }
  if(e.key==='Enter'&&visible&&active>=0&&results[active]){e.preventDefault();choose(results[active]);}
 }
 return <section ref={wrapper} className="hqGlobalSearch hqCommandSearch" aria-label="Search all HQ" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))close()}}>
  <div className="searchWrap hqCommandInput"><Search size={20}/><input ref={input} type="search" aria-label="Search all HQ" aria-expanded={visible} aria-controls={visible?'hq-command-results':undefined} placeholder="Find anything or jump to an action…" value={query} onFocus={()=>setVisible(true)} onClick={()=>setVisible(true)} onChange={e=>{setQuery(e.target.value);setVisible(true);setActive(-1)}} onKeyDown={onSearchKey}/>
   {query?<button type="button" className="iconBtn" aria-label="Clear search" onClick={()=>{setQuery('');setActive(-1);setVisible(true);input.current?.focus()}}><X size={17}/></button>:<button type="button" className="hqCommandShortcut" aria-label="Open quick actions" onClick={()=>{setVisible(v=>!v);setActive(-1);if(!visible)input.current?.focus()}}><Command size={13}/><span>K</span><span className="hqCommandMobile">Actions</span></button>}
  </div>
  {visible&&<div className="hqSearchResults hqCommandResults" id="hq-command-results" aria-label="Search results and quick actions">
   <div className="hqCommandTop"><div><strong>{query.trim()?'Results':'HQ quick actions'}</strong><small>{query.trim()?'Open a record or jump straight to a task.':'Find what you need without digging through menus.'}</small></div><button type="button" aria-label="Close quick actions" onClick={()=>{close();input.current?.blur()}}><X size={17}/></button></div>
   {!results.length&&<p className="muted" role="status">No matching records or actions.</p>}
   {results.map((r,index)=><div key={r.key}>{(index===0||results[index-1].group!==r.group)&&<p className="hqCommandGroup">{r.group}</p>}<button type="button" ref={el=>{options.current[index]=el}} className="hqCommandResult" data-active={active===index} onClick={()=>choose(r)} onMouseEnter={()=>setActive(index)}><span className="rowIcon"><r.icon size={18}/></span><span><strong>{r.title}</strong><small>{r.detail}</small></span><ChevronRight size={17}/></button></div>)}
   <div className="hqCommandFooter"><span><ArrowUp size={13}/><ArrowDown size={13}/> Navigate</span><span>Enter to open</span><span>Esc to close</span></div>
  </div>}
 </section>
}
