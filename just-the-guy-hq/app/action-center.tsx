'use client';
import {useMemo,useState} from 'react';
import {ArrowRight,CalendarClock,CheckCircle2,ChevronDown,ClipboardList,FileText,Receipt,TriangleAlert} from 'lucide-react';
import type {Document,Job,Store} from '../lib/data';
import {attentionItems} from '../lib/action-center';
import styles from './action-center.module.css';

export default function ActionCenter({store,organizationId,today,onJob,onDocument}:{store:Store;organizationId:string;today:string;onJob:(job:Job)=>void;onDocument:(doc:Document)=>void}){
 const [filter,setFilter]=useState<'all'|'work'|'billing'>('all'),[expanded,setExpanded]=useState(false);
 const items=useMemo(()=>attentionItems(store,organizationId,today),[store,organizationId,today]);
 const counts={all:items.length,work:items.filter(i=>i.category==='work').length,billing:items.filter(i=>i.category==='billing').length};
 const filtered=items.filter(i=>filter==='all'||i.category===filter);
 const visible=expanded?filtered:filtered.slice(0,3);
 return <section className={styles.card} aria-label="Action center">
  <div className={styles.head}><span className={styles.miniIcon}><ClipboardList size={20}/></span><div><span className={styles.eyebrow}>NEXT STEPS</span><h3>Action center</h3><p>Pick up where work needs attention.</p></div><span className={styles.count}>{counts.all}</span></div>
  <div className={styles.filters} aria-label="Filter next steps">{(['all','work','billing'] as const).map(f=><button key={f} type="button" aria-pressed={filter===f} onClick={()=>{setFilter(f);setExpanded(false)}}>{f==='all'?'All':f==='work'?'Jobs':'Billing'} <span>{counts[f]}</span></button>)}</div>
  <div className={styles.list}>{visible.map(i=>{
   const Name=i.record.title;const client=store.clients.find(c=>c.id===i.record.client_id&&c.organization_id===organizationId);
   const Icon=i.priority<=1?TriangleAlert:i.category==='work'?CalendarClock:(i.record.kind==='invoice'?Receipt:FileText);
   return <button key={i.key} type="button" className={styles.row} onClick={()=>i.category==='work'?onJob(i.record):onDocument(i.record)}><span className={styles.statusIcon} data-urgent={i.priority<=1}><Icon size={18}/></span><span className={styles.rowText}><strong>{i.label}</strong><span>{client?.name||'Customer'} · {i.category==='billing'?i.record.number:Name}</span><small>{i.detail}</small></span><ArrowRight size={16} className={styles.arrow}/></button>
  })}{!filtered.length&&<div className={styles.empty}><CheckCircle2 size={24}/><strong>No items to review{filter==='all'?'':' here'}</strong><span>New next steps appear as your records change.</span></div>}</div>
  {filtered.length>3&&<button className={styles.more} type="button" onClick={()=>setExpanded(v=>!v)}>{expanded?'Show fewer':'See all '+filtered.length+' items'} <ChevronDown size={15} style={{transform:expanded?'rotate(180deg)':undefined}}/></button>}
  <p className={styles.footer}>Internal reminders only. Nothing is sent automatically.</p>
 </section>
}
