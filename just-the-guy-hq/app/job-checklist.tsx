'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import {CheckCircle2,ListChecks,Plus,Trash2} from 'lucide-react';
import {type JobChecklistItem,checklistKey,gutterChecklist,missingChecklistTitles,checklistProgress} from '../lib/job-checklist';

const db=process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY):null;
export default function JobChecklist({organizationId,jobId}:{organizationId:string;jobId:string}){
 const [items,setItems]=useState<JobChecklistItem[]>([]);
 const [title,setTitle]=useState('');
 const [error,setError]=useState('');
 const [loaded,setLoaded]=useState(false);
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const key=checklistKey(organizationId);
 const demo=organizationId==='demo'||!db;
 const progress=checklistProgress(items);
 const load=useCallback(async()=>{
  setError('');setLoaded(false);
  try{
   if(demo){const all:JobChecklistItem[]=JSON.parse(localStorage.getItem(key)||'[]');setItems(all.filter(i=>i.job_id===jobId));}
   else{const {data,error}=await db!.from('job_checklist_items').select('*').eq('organization_id',organizationId).eq('job_id',jobId).order('created_at').order('id');if(error)throw new Error(error.code==='PGRST205'?'The checklist database upgrade is not installed in this test workspace yet.':error.message);setItems(data||[]);}
   setLoaded(true);
  }catch(e){setError(e instanceof Error?e.message:'Unable to load this job checklist.')}
 },[demo,key,organizationId,jobId]);
 useEffect(()=>{void load()},[load]);
 function saveDemo(next:JobChecklistItem[]){
  const all:JobChecklistItem[]=JSON.parse(localStorage.getItem(key)||'[]');
  localStorage.setItem(key,JSON.stringify([...all.filter(i=>i.job_id!==jobId),...next]));
  setItems(next);
 }
 async function run(action:()=>Promise<void>){
  if(!loaded||lock.current)return;lock.current=true;setBusy(true);setError('');
  try{await action()}catch(e){setError(e instanceof Error?e.message:'Unable to update this checklist.')}
  finally{lock.current=false;setBusy(false);}
 }
 function add(requested:readonly string[],custom=false){
  void run(async()=>{
   const titles=missingChecklistTitles(items,requested);
   if(!titles.length){if(custom)setError('Enter a new checklist item that is not already on this job.');return;}
   if(demo){const now=new Date().toISOString();saveDemo([...items,...titles.map(title=>({id:crypto.randomUUID(),organization_id:organizationId,job_id:jobId,title,done:false,completed_at:null,created_at:now}))]);}
   else{const {data,error}=await db!.from('job_checklist_items').insert(titles.map(title=>({organization_id:organizationId,job_id:jobId,title}))).select('*');if(error||data?.length!==titles.length)throw new Error(error?.message||'Checklist items were not confirmed. Refresh and check.');setItems(prev=>[...prev,...data]);}
   if(custom)setTitle('');
  });
 }
 function toggle(item:JobChecklistItem){
  void run(async()=>{
   const done=!item.done;
   if(demo){saveDemo(items.map(i=>i.id===item.id?{...i,done,completed_at:done?new Date().toISOString():null}:i));}
   else{const {data,error}=await db!.from('job_checklist_items').update({done}).eq('organization_id',organizationId).eq('job_id',jobId).eq('id',item.id).eq('done',item.done).select('*').maybeSingle();if(error||!data)throw new Error(error?.message||'This item changed. Refresh before retrying.');setItems(prev=>prev.map(i=>i.id===item.id?data:i));}
  });
 }
 function remove(item:JobChecklistItem){
  if(item.done||!confirm('Remove this unfinished checklist item?'))return;
  void run(async()=>{
   if(demo)saveDemo(items.filter(i=>i.id!==item.id));
   else{const {data,error}=await db!.from('job_checklist_items').delete().eq('organization_id',organizationId).eq('job_id',jobId).eq('id',item.id).eq('done',false).select('id');if(error||!data?.length)throw new Error(error?.message||'Checklist item changed; refresh first.');setItems(prev=>prev.filter(i=>i.id!==item.id));}
  });
 }
 return <section className="hqChecklist" aria-label="Job checklist">
  <div className="hqChecklistHead"><div><ListChecks size={19}/><strong>Job checklist</strong></div><span>{progress.done} of {progress.total} complete</span></div>
  <div className="hqChecklistProgress" role="progressbar" aria-label="Checklist completion" aria-valuemin={0} aria-valuemax={Math.max(progress.total,1)} aria-valuenow={progress.done}><span style={{width:progress.total?progress.done/progress.total*100+'%':'0%'}}/></div>
  {!loaded&&!error&&<p className="muted">Loading checklist…</p>}
  {error&&<div className="error" role="alert">{error}</div>}
  {loaded&&<><p className="muted">Keep practical tasks with this job. Checking an item does not notify the customer.</p><ul className="hqChecklistRows">{items.map(item=><li key={item.id} className={item.done?'hqChecklistDone':''}><label><input type="checkbox" checked={item.done} disabled={busy} onChange={()=>toggle(item)}/><span>{item.title}</span>{item.done&&<CheckCircle2 size={16}/>}</label>{!item.done&&<button type="button" className="iconBtn" aria-label={'Remove '+item.title} disabled={busy} onClick={()=>remove(item)}><Trash2 size={15}/></button>}</li>)}</ul>
  <button type="button" className="outline" disabled={busy||!missingChecklistTitles(items,gutterChecklist).length} onClick={()=>add(gutterChecklist)}>Add standard gutter checklist</button>
  <div className="hqChecklistAdd"><input aria-label="New checklist item" value={title} maxLength={160} placeholder="Add a task for this job" onChange={e=>setTitle(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add([title],true)}}}/><button type="button" className="primary" disabled={busy||!title.trim()} onClick={()=>add([title],true)}><Plus size={16}/> Add task</button></div></>}
  {!loaded&&error&&<button type="button" className="outline" onClick={()=>void load()}>Retry checklist</button>}
 </section>;
}
