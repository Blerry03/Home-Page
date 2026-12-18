'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import {Archive,Camera,Download,FileText,Upload} from 'lucide-react';
import {type JobFile,type JobFileKind,jobFileKinds,jobFilePath,jobFileError,demoJobFiles,putDemoJobFile} from '../lib/job-files';
const db=process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY):null;
const bucket='hq-job-files';
const labels:Record<JobFileKind,string>={before:'Before',during:'During',after:'After',document:'Documents'};
type GalleryItem=JobFile&{blob?:Blob};
export default function JobFiles({organizationId,jobId}:{organizationId:string;jobId:string}){
 const demo=organizationId==='demo'||!db;
 const [open,setOpen]=useState(false),[items,setItems]=useState<GalleryItem[]>([]),[kind,setKind]=useState<JobFileKind>('before'),[caption,setCaption]=useState(''),[showArchived,setShowArchived]=useState(false),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[error,setError]=useState('');
 const input=useRef<HTMLInputElement>(null),lock=useRef(false);
 const load=useCallback(async()=>{
  setError('');setLoaded(false);
  try{
   if(demo)setItems((await demoJobFiles(organizationId,jobId)).sort((a,b)=>b.created_at.localeCompare(a.created_at)));
   else{
    const all:JobFile[]=[];
    for(let offset=0;;offset+=100){const {data,error}=await db!.from('job_files').select('*').eq('organization_id',organizationId).eq('job_id',jobId).order('created_at',{ascending:false}).order('id').range(offset,offset+99);if(error)throw Error(error.code==='PGRST205'?'The private file-storage upgrade is not installed in this test workspace yet.':error.message);all.push(...(data||[]));if(!data||data.length<100)break;}
    setItems(all);
   }
   setLoaded(true);
  }catch(e){setError(e instanceof Error?e.message:'Could not load job files.')}
 },[demo,organizationId,jobId]);
 useEffect(()=>{if(open)void load()},[open,load]);
 async function run(action:()=>Promise<void>){if(!loaded||lock.current)return;lock.current=true;setBusy(true);setError('');try{await action()}catch(e){setError(e instanceof Error?e.message:'Could not update job files.')}finally{lock.current=false;setBusy(false)}}
 function upload(){if(!file)return;const invalid=jobFileError(file,kind);if(invalid){setError(invalid);return;}void run(async()=>{
  const row:JobFile={id:crypto.randomUUID(),organization_id:organizationId,job_id:jobId,kind,name:file.name,mime_type:file.type,size_bytes:file.size,caption:caption.trim(),created_at:new Date().toISOString(),state:'pending'};
  if(demo)await putDemoJobFile({...row,state:'ready',blob:file});
  else{
   const {error:metaError}=await db!.from('job_files').insert(row);if(metaError)throw Error(metaError.message);
   setItems(prev=>[row,...prev]);
   const {error:upError}=await db!.storage.from(bucket).upload(jobFilePath(row),file,{upsert:false,contentType:row.mime_type,cacheControl:'0'});
   if(upError)throw Error('Upload did not finish. The incomplete record can be archived before retrying. '+upError.message);
   const {data,error}=await db!.from('job_files').update({state:'ready'}).eq('organization_id',organizationId).eq('job_id',jobId).eq('id',row.id).eq('state','pending').select('id').maybeSingle();
   if(error||!data)throw Error('File was uploaded but its record was not confirmed. Refresh before archiving or retrying.');
  }
  setFile(null);setCaption('');if(input.current)input.current.value='';await load();
 })}
 function archive(item:GalleryItem){if(!confirm('Archive this file? It will be hidden from the active job gallery, but retained in history.'))return;void run(async()=>{
  if(demo){if(!item.blob)throw Error('File is missing.');await putDemoJobFile({...item,blob:item.blob,state:'archived'});}
  else{const {data,error}=await db!.from('job_files').update({state:'archived'}).eq('organization_id',organizationId).eq('job_id',jobId).eq('id',item.id).eq('state',item.state).select('id').maybeSingle();if(error||!data)throw Error(error?.message||'File changed. Refresh and try again.');}
  await load();
 })}
 async function download(item:GalleryItem){void run(async()=>{const blob=await readBlob(item);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=item.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)})}
 async function readBlob(item:GalleryItem){if(item.blob)return item.blob;const {data,error}=await db!.storage.from(bucket).download(jobFilePath(item));if(error||!data)throw Error(error?.message||'File unavailable');return data;}
 const active=items.filter(i=>showArchived?i.state==='archived':i.state!=='archived');
 return <section className="hqJobFiles" aria-label="Job photos and documents">
  <button type="button" className="hqFilesToggle" onClick={()=>setOpen(v=>!v)} aria-expanded={open}><Camera size={20}/><strong>Job photos & documents</strong><span>{open?'Hide':'Open gallery'}</span></button>
  {open&&<><p className="muted">{demo?'Preview workspace: test files stay in this browser only.':'Private job files. Nothing uploaded here is posted or sent to customers.'}</p>
  {!loaded&&!error&&<p className="muted">Loading files…</p>}{error&&<p className="error" role="alert">{error}</p>}
  {loaded?<><div className="hqFileForm"><label>File category<select value={kind} onChange={e=>setKind(e.target.value as JobFileKind)}>{jobFileKinds.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label><label>Choose file<input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{setFile(e.target.files?.[0]||null);setError('')}}/></label><label>Caption (optional)<input value={caption} onChange={e=>setCaption(e.target.value)} maxLength={300} placeholder="e.g. North elevation after installation"/></label><button className="primary" type="button" disabled={busy||!file} onClick={upload}><Upload size={16}/> {busy?'Working…':'Upload file'}</button></div>
  <label className="hqFilesArchive"><input type="checkbox" checked={showArchived} onChange={e=>setShowArchived(e.target.checked)}/> Show archived file history</label>
  {!active.length&&<p className="muted">{showArchived?'No archived files.':'No files yet. Add before, during and after photos, or supporting PDF documents.'}</p>}
  {jobFileKinds.map(k=>{const group=active.filter(i=>i.kind===k);return group.length>0&&<div key={k}><h4>{labels[k]} <small>({group.length})</small></h4><div className="hqFilesGrid">{group.map(i=><article key={i.id} className="hqFileCard">{i.state==='ready'&&i.mime_type.startsWith('image/')?<Photo item={i}/>:<div className="hqFileIcon"><FileText size={30}/></div>}<strong title={i.name}>{i.name}</strong><small>{i.state==='pending'?'Incomplete upload':i.state==='archived'?'Archived':new Date(i.created_at).toLocaleDateString()} · {(i.size_bytes/1024).toFixed(1)} KB</small>{i.caption&&<p>{i.caption}</p>}<div className="cardActions">{i.state==='ready'&&<button type="button" className="outline" aria-label={'Download '+i.name} disabled={busy} onClick={()=>download(i)}><Download size={15}/> Download</button>}{i.state!=='archived'&&<button type="button" className="outline" aria-label={'Archive '+i.name} disabled={busy} onClick={()=>archive(i)}><Archive size={15}/></button>}</div></article>)}</div></div>})}</>:error&&<button className="outline" type="button" onClick={()=>void load()}>Retry gallery</button>}</>}
 </section>;
}
function Photo({item}:{item:GalleryItem}){
 const [url,setUrl]=useState(''),[failed,setFailed]=useState(false);
 useEffect(()=>{let cancelled=false;let local='';async function load(){try{let blob=item.blob;if(!blob){const {data,error}=await db!.storage.from(bucket).download(jobFilePath(item));if(error||!data)throw Error('Cannot load photo');blob=data;}if(cancelled)return;local=URL.createObjectURL(blob);setUrl(local)}catch{if(!cancelled)setFailed(true)}}void load();return()=>{cancelled=true;if(local)URL.revokeObjectURL(local)}},[item]);
 return url&&!failed?<img className="hqFileThumb" src={url} alt={item.caption||item.name} onError={()=>setFailed(true)}/>:<div className="hqFileIcon"><Camera size={26}/><small>{failed?'Preview unavailable':'Loading photo…'}</small></div>;
}
