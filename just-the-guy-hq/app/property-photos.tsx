'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import {Archive,Camera,Download,Upload} from 'lucide-react';
import {type PropertyPhoto,type PropertyPhotoMime,propertyPhotoBucket,propertyPhotoPath,propertyPhotoError,propertyPhotoSignature,demoPropertyPhotos,putDemoPropertyPhoto,validateInvoicePhotoSelection,maxInvoicePhotos,maxInvoicePhotoBytes} from '../lib/property-photos';
const db=process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY):null;
type GalleryItem=PropertyPhoto&{blob?:Blob};
type Props={organizationId:string;propertyId:string;selectedIds?:string[];onSelectionChange?:(ids:string[])=>void};
export default function PropertyPhotos({organizationId,propertyId,selectedIds=[],onSelectionChange}:Props){
 const demo=organizationId==='demo';
 const picker=Boolean(onSelectionChange);
 const [open,setOpen]=useState(false),[items,setItems]=useState<GalleryItem[]>([]),[caption,setCaption]=useState(''),[showArchived,setShowArchived]=useState(false),[files,setFiles]=useState<File[]>([]),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[error,setError]=useState('');
 const input=useRef<HTMLInputElement>(null),lock=useRef(false);
 const load=useCallback(async()=>{
  setError('');setLoaded(false);
  try{
   if(demo)setItems((await demoPropertyPhotos(organizationId,propertyId)).sort((a,b)=>b.created_at.localeCompare(a.created_at)));
   else{
    if(!db)throw Error('Connect the HQ database before uploading property photos.');
    const all:PropertyPhoto[]=[];
    for(let offset=0;;offset+=100){const {data,error}=await db.from('property_photos').select('*').eq('organization_id',organizationId).eq('property_id',propertyId).order('created_at',{ascending:false}).order('id').range(offset,offset+99);if(error)throw Error(error.code==='PGRST205'?'The private property photo upgrade is not installed in this test workspace yet.':error.message);all.push(...(data||[]));if(!data||data.length<100)break;}
    setItems(all);
   }
   setLoaded(true);
  }catch(e){setError(e instanceof Error?e.message:'Could not load property photos.')}
 },[demo,organizationId,propertyId]);
 useEffect(()=>{if(open)void load()},[open,load]);
 async function run(action:()=>Promise<void>){if(!loaded||lock.current)return;lock.current=true;setBusy(true);setError('');try{await action()}catch(e){setError(e instanceof Error?e.message:'Could not update the photo gallery.')}finally{lock.current=false;setBusy(false)}}
 function upload(){if(!files.length)return;
  const invalid=files.map(propertyPhotoError).find(Boolean);
  if(invalid){setError(invalid);return;}
  void run(async()=>{
   for(const file of files){if(!propertyPhotoSignature(new Uint8Array(await file.slice(0,12).arrayBuffer()),file.type))throw Error(file.name+' does not match its declared photo type.');}
   let completed=0;
   try{
    for(const file of files){
     const row:PropertyPhoto={id:crypto.randomUUID(),organization_id:organizationId,property_id:propertyId,name:file.name,mime_type:file.type as PropertyPhotoMime,size_bytes:file.size,caption:caption.trim(),created_at:new Date().toISOString(),state:'pending'};
     if(demo)await putDemoPropertyPhoto({...row,state:'ready',blob:file});
     else{
      const {error:metaError}=await db!.from('property_photos').insert(row);if(metaError)throw Error(metaError.message);
      const {error:upError}=await db!.storage.from(propertyPhotoBucket).upload(propertyPhotoPath(row),file,{upsert:false,contentType:row.mime_type,cacheControl:'0'});
      if(upError)throw Error('Upload did not finish. Archive the incomplete record before retrying the affected photo.');
      const {data,error}=await db!.from('property_photos').update({state:'ready'}).eq('organization_id',organizationId).eq('property_id',propertyId).eq('id',row.id).eq('state','pending').select('id').maybeSingle();
      if(error||!data)throw Error('Photo was uploaded but its record was not confirmed. Refresh before retrying.');
     }
     completed++;
    }
   }catch(e){await load();setFiles([]);if(input.current)input.current.value='';throw Error((completed?completed+' photo(s) saved. ':'')+(e instanceof Error?e.message:'Upload failed.'))}
   setFiles([]);setCaption('');if(input.current)input.current.value='';await load();
  });
 }
 function archive(item:GalleryItem){if(!confirm('Archive this photo? It will be hidden from the active gallery and unavailable to attach.'))return;void run(async()=>{
  if(demo){if(!item.blob)throw Error('Photo is missing.');await putDemoPropertyPhoto({...item,blob:item.blob,state:'archived'});}
  else{const {data,error}=await db!.from('property_photos').update({state:'archived'}).eq('organization_id',organizationId).eq('property_id',propertyId).eq('id',item.id).eq('state',item.state).select('id').maybeSingle();if(error||!data)throw Error(error?.message||'Photo changed. Refresh and try again.');}
  onSelectionChange?.(selectedIds.filter(id=>id!==item.id));
  await load();
 })}
 function toggle(item:GalleryItem){const next=selectedIds.includes(item.id)?selectedIds.filter(id=>id!==item.id):[...selectedIds,item.id];const invalid=validateInvoicePhotoSelection(items,next);if(invalid){setError(invalid);return;}setError('');onSelectionChange?.(next)}
 function download(item:GalleryItem){void run(async()=>{const blob=await photoBlob(item);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=item.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)})}
 const active=items.filter(i=>showArchived?i.state==='archived':i.state!=='archived');
 const selectedBytes=items.filter(i=>selectedIds.includes(i.id)).reduce((s,i)=>s+i.size_bytes,0);
 return <section className="hqJobFiles" aria-label={picker?'Invoice photos':'Property photo gallery'}>
  <button type="button" className="hqFilesToggle" onClick={()=>setOpen(v=>!v)} aria-expanded={open}><Camera size={20}/><strong>{picker?'Completion photos (optional)':'Property photo gallery'}</strong><span>{open?'Hide':picker&&selectedIds.length?selectedIds.length+' selected':'Open gallery'}</span></button>
  {open&&<><p className="muted">{demo?'Preview workspace: photos are saved in this browser only. Use test images.':'Photos are stored privately with this property.'} {picker?'Choose only the photos you want to attach to this invoice. Uploads alone are not sent.':'These photos are not sent to customers automatically.'}</p>
  {!loaded&&!error&&<p className="muted">Loading photos…</p>}{error&&<p className="error" role="alert">{error}</p>}
  {loaded?<><div className="hqFileForm"><label>Choose photos<input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>{setFiles(Array.from(e.target.files||[]));setError('')}}/></label><label>Caption (optional)<input value={caption} onChange={e=>setCaption(e.target.value)} maxLength={300} placeholder="e.g. Gutters after installation"/></label><button className="primary" type="button" disabled={busy||!files.length} onClick={upload}><Upload size={16}/> {busy?'Working…':'Save to property'}</button></div>
  {picker&&<p className="muted" role="status">{selectedIds.length} selected • {(selectedBytes/(1024*1024)).toFixed(1)} MB (limit {maxInvoicePhotos} photos, {maxInvoicePhotoBytes/(1024*1024)} MB total){selectedIds.length>0&&<button className="outline" type="button" onClick={()=>onSelectionChange?.([])} style={{marginLeft:8}}>Clear selection</button>}</p>}
  <label className="hqFilesArchive"><input type="checkbox" checked={showArchived} onChange={e=>setShowArchived(e.target.checked)}/> Show archived photo history</label>
  {!active.length&&<p className="muted">{showArchived?'No archived photos.':'No property photos yet. Upload some now or come back later.'}</p>}
  <div className="hqFilesGrid">{active.map(i=><article key={i.id} className="hqFileCard" style={selectedIds.includes(i.id)?{border:'2px solid #268548'}:undefined}>{i.state==='ready'?<Photo item={i}/>:<div className="hqFileIcon"><Camera size={26}/></div>}<strong title={i.name}>{i.name}</strong><small>{i.state==='pending'?'Incomplete upload':i.state==='archived'?'Archived':new Date(i.created_at).toLocaleDateString()} · {(i.size_bytes/1024).toFixed(1)} KB</small>{i.caption&&<p>{i.caption}</p>}{picker&&i.state==='ready'&&<label className="hqFilesArchive" style={{marginTop:4}}><input type="checkbox" checked={selectedIds.includes(i.id)} onChange={()=>toggle(i)}/> Attach to invoice</label>}<div className="cardActions">{i.state==='ready'&&<button type="button" className="outline" aria-label={'Download '+i.name} disabled={busy} onClick={()=>download(i)}><Download size={15}/> Download</button>}{i.state!=='archived'&&<button type="button" className="outline" aria-label={'Archive '+i.name} disabled={busy} onClick={()=>archive(i)}><Archive size={15}/></button>}</div></article>)}</div></>:error&&<button className="outline" type="button" onClick={()=>void load()}>Retry gallery</button>}</>}
 </section>;
}
async function photoBlob(item:GalleryItem){if(item.blob)return item.blob;if(!db)throw Error('Photo is unavailable.');const {data,error}=await db.storage.from(propertyPhotoBucket).download(propertyPhotoPath(item));if(error||!data)throw Error('Photo is unavailable.');return data;}
function Photo({item}:{item:GalleryItem}){
 const [url,setUrl]=useState(''),[failed,setFailed]=useState(false);
 useEffect(()=>{let stop=false;let local='';photoBlob(item).then(blob=>{if(!stop){local=URL.createObjectURL(blob);setUrl(local)}}).catch(()=>{if(!stop)setFailed(true)});return()=>{stop=true;if(local)URL.revokeObjectURL(local)}},[item]);
 return url&&!failed?<img className="hqFileThumb" src={url} alt={item.caption||item.name} onError={()=>setFailed(true)}/>:<div className="hqFileIcon"><Camera size={26}/><small>{failed?'Preview unavailable':'Loading photo…'}</small></div>;
}
