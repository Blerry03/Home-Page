'use client';
import {useEffect,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import {FileCheck2,LockKeyhole,ExternalLink} from 'lucide-react';
import type {Document} from '../lib/data';
import type {CustomerDocument} from '../lib/customer-document';
import {validBillingEmail} from '../lib/billing-delivery';
import {type SpecialOrderDraft,normalizedSpecialOrder} from '../lib/special-order';
const db=process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY):null;
const demoKey='jtg-demo-signing-packets-v1';
const sample='DEMONSTRATION ONLY — not an approved service contract.\n\nThe sample contract would list the parties, service address, payment terms, scheduling and weather delays, written change orders, site access and protection, disposal, warranties and exclusions, cancellation notices where applicable, and signatures of both parties.\n\nReplace this sample with a reviewed contract before use with a customer.';
type DemoPacket={id:string;estimateId:string;number:string;title:string;scopeSnapshot:CustomerDocument;contractText:string;version:number;createdAt:string;specialOrder?:SpecialOrderDraft};
type History={id:string;version:number;created_at:string;scope_hash?:string;contract_hash?:string;scopeSigned?:boolean;contractSigned?:boolean;specialOrderRequired?:boolean;specialOrderSigned?:boolean};
const receiptsKey='jtg-demo-signing-receipts-v1';
export default function EstimateAgreements({organizationId,estimate,scopeSnapshot,hasUnsavedChanges,lineCount,specialOrder,forceOpen=0}:{organizationId:string;estimate:Document;scopeSnapshot:CustomerDocument;hasUnsavedChanges:boolean;lineCount:number;specialOrder:SpecialOrderDraft;forceOpen?:number}){
 const demo=!db||organizationId==='demo';
 const [open,setOpen]=useState(false),[text,setText]=useState(''),[history,setHistory]=useState<History[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const key='jtg-signing-contract-draft:'+organizationId+':'+estimate.id;
 useEffect(()=>{if(forceOpen>0)setOpen(true)},[forceOpen]);
 function demoHistory(){
  const packets:DemoPacket[]=JSON.parse(localStorage.getItem(demoKey)||'[]');const receipts=JSON.parse(localStorage.getItem(receiptsKey)||'{}');
  return packets.filter(p=>p.estimateId===estimate.id).sort((a,b)=>b.version-a.version).map(p=>{const receipt=Array.isArray(receipts)?receipts.find(r=>r.packetId===p.id):receipts[p.id];return {id:p.id,version:p.version,created_at:p.createdAt,scopeSigned:Boolean(receipt?.estimate),contractSigned:Boolean(receipt?.contract),specialOrderRequired:Boolean(p.specialOrder?.enabled),specialOrderSigned:Boolean(receipt?.specialOrder)};});
 }
 useEffect(()=>{if(!demo||!open)return;const refresh=(e:StorageEvent)=>{if(e.key===receiptsKey||e.key===demoKey){try{setHistory(demoHistory())}catch{}}};window.addEventListener('storage',refresh);return()=>window.removeEventListener('storage',refresh)},[demo,open,estimate.id]);

 async function load(){
  setLoaded(false);setError('');
  try{
   if(demo){setText(localStorage.getItem(key)||'');setHistory(demoHistory());}
   else{
    const [draft,packets]=await Promise.all([db!.from('estimate_contract_drafts').select('contract_text').eq('organization_id',organizationId).eq('estimate_id',estimate.id).maybeSingle(),db!.from('signing_packets').select('*').eq('organization_id',organizationId).eq('estimate_id',estimate.id).order('version',{ascending:false})]);
    if(draft.error||packets.error)throw Error('Contract workspace upgrade is not installed or accessible in this test deployment yet.');
    setText(draft.data?.contract_text||'');
    const rows=packets.data||[];
    if(rows.length){const {data:events,error}=await db!.from('signing_events').select('packet_id,kind').eq('organization_id',organizationId).in('packet_id',rows.map(r=>r.id));if(error)throw Error('Signature audit history could not be loaded.');setHistory(rows.map(row=>({...row,scopeSigned:events?.some(e=>e.packet_id===row.id&&e.kind==='scope'),contractSigned:events?.some(e=>e.packet_id===row.id&&e.kind==='contract'),specialOrderRequired:Boolean(row.special_order_snapshot),specialOrderSigned:events?.some(e=>e.packet_id===row.id&&e.kind==='special_order')})));}else setHistory([]);

   }
   setLoaded(true);
  }catch(e){setError(e instanceof Error?e.message:'Could not load contract drafts.')}
 }
 useEffect(()=>{if(open)void load()},[open,estimate.id,organizationId]);
 async function saveDraft(){
  if(demo)localStorage.setItem(key,text);
  else{const {error}=await db!.rpc('hq_save_contract_draft',{org:organizationId,estimate_id:estimate.id,contract_text:text});if(error)throw Error(error.message);}
 }
 async function save(){if(!loaded||busy)return;setBusy(true);setError('');setMessage('');try{await saveDraft();setMessage('Separate contract draft saved. Nothing has been sent or signed.')}catch(e){setError(e instanceof Error?e.message:'Could not save draft.')}finally{setBusy(false);}}
 async function prepare(){
  if(!loaded||busy)return;
  if(hasUnsavedChanges){setError('Save the estimate details first, so the exact scope and amount can be preserved.');return;}
  if(!validBillingEmail(estimate.recipient_email||'')||lineCount<1){setError('Save a valid recipient email and at least one estimate line before preparing agreements.');return;}
  if(!text.trim()){setError('Add the separate service contract before preparing agreements.');return;}
  if(!demo&&text.includes('DEMONSTRATION ONLY')){setError('Replace demonstration text with your reviewed service contract before preparing a real signing packet.');return;}
  if(!confirm(demo?'Prepare a sample scope and contract version? This is a simulation.':'Freeze the saved estimate scope and service contract as a new unsigned version? This will not send or sign anything.'))return;
  setBusy(true);setError('');setMessage('');
  try{
   await saveDraft();
   if(demo){
    const packets:DemoPacket[]=JSON.parse(localStorage.getItem(demoKey)||'[]');
    const latest=packets.filter(p=>p.estimateId===estimate.id).sort((a,b)=>b.version-a.version)[0];
    if(!latest||JSON.stringify(latest.scopeSnapshot)!==JSON.stringify(scopeSnapshot)||latest.contractText!==text.trim()||JSON.stringify(normalizedSpecialOrder(latest.specialOrder||{enabled:false,details:'',maximumAmount:null}))!==JSON.stringify(normalizedSpecialOrder(specialOrder)))localStorage.setItem(demoKey,JSON.stringify([...packets,{id:crypto.randomUUID(),estimateId:estimate.id,number:estimate.number,title:estimate.title,scopeSnapshot,contractText:text.trim(),...(specialOrder.enabled?{specialOrder:normalizedSpecialOrder(specialOrder)}:{}),version:(latest?.version||0)+1,createdAt:new Date().toISOString()}]));
   }else{
    const {data,error}=await db!.rpc('hq_prepare_signing_packet',{org:organizationId,estimate_id:estimate.id,contract_text:text.trim()});if(error||!data)throw Error(error?.message||'Preparation could not be confirmed.');
   }
   await load();setMessage('Unsigned version ready. No customer message or signature was made.');
  }catch(e){setError(e instanceof Error?e.message:'Could not prepare agreements.')}finally{setBusy(false);}
 }
 async function exportRecord(id:string){
  if(demo)return;
  setError('');try{
   const [packet,events]=await Promise.all([db!.from('signing_packets').select('*').eq('id',id).eq('organization_id',organizationId).eq('estimate_id',estimate.id).maybeSingle(),db!.from('signing_events').select('kind,snapshot_hash,signer_name,signer_email,consent_text,signed_at,verification_ref').eq('packet_id',id).eq('organization_id',organizationId).order('signed_at')]);
   if(packet.error||!packet.data||events.error)throw Error('Could not verify the signed record.');
   const content={packet:packet.data,signatureEvents:events.data||[]};
   const url=URL.createObjectURL(new Blob([JSON.stringify(content,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='HQ-agreement-'+estimate.number.replace(/[^a-zA-Z0-9_-]/g,'-')+'-v'+packet.data.version+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
  }catch(e){setError(e instanceof Error?e.message:'Unable to export copy.')}
 }
 return <section id="hq-estimate-agreements" className="hqJobFiles" aria-label="Estimate scope and service contract">
  <button type="button" className="hqFilesToggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><FileCheck2 size={20}/><strong>Scope acceptance & separate contract</strong><span>{open?'Hide':'Open'}</span></button>
  {open&&<><p className="muted">Prepare separate records. The estimate confirms the quoted work and price. The service contract covers the other agreed conditions. A marked special-order estimate also requires its own materials acknowledgment.</p>
   <div className="hqCaution"><LockKeyhole size={18}/><strong>{demo?'Demo signing only':'Signing verification pending'}</strong><p>No actual agreement is formed in this preview. Live signing needs verified customer identity, consent, durable copies and attorney-reviewed contract language.</p></div>
   {error&&<div className="error" role="alert">{error}</div>}{message&&<div className="success" role="status">{message}</div>}
   {loaded?<><div className="hqJobBilling"><strong>1. Estimate scope acceptance</strong><p>{estimate.number} · {estimate.title} · {scopeSnapshot.total.toLocaleString('en-US',{style:'currency',currency:'USD'})}</p><p className="muted">The saved line items, dates, property and estimate scope terms will be preserved together. Changes require a new version and fresh signatures.</p></div>
    {specialOrder.enabled&&<div className="hqJobBilling"><strong>2. Special-order materials acknowledgment</strong><p>{specialOrder.details}</p>{specialOrder.maximumAmount!=null&&<p>Disclosed maximum: {specialOrder.maximumAmount.toLocaleString('en-US',{style:'currency',currency:'USD'})}</p>}<p className="muted">Included as a distinct signature before the service contract. Applicable cancellation and refund rights are preserved.</p></div>}
    <label>{specialOrder.enabled?'3. Separate service contract':'2. Separate service contract'}<textarea rows={9} value={text} onChange={e=>setText(e.target.value)} placeholder="Paste your reviewed contract text here. The estimate scope terms remain separate." maxLength={60000}/></label>
    <p className="muted">Possible contract topics: parties and job address; project schedule; payment/deposit terms; change orders; cleanup, warranty and exclusions; any required cancellation disclosures; customer and company signatures. <a href="https://www.michigan.gov/lara/bureau-list/bcc/sections/licensing-section/residential-builders/lic-info/helpful-information-for-homeowners" target="_blank" rel="noreferrer">Michigan homeowner guidance</a>.</p>
    <div className="cardActions">{demo&&<button className="outline" type="button" onClick={()=>setText(sample)}>Load sample contract</button>}<button className="outline" type="button" disabled={busy} onClick={()=>void save()}>Save contract draft</button><button className="primary" type="button" disabled={busy||!text.trim()} onClick={()=>void prepare()}>Prepare signing version</button></div>
    {history.length>0&&<div className="hqJobBilling"><strong>Version history</strong>{history.map((p,i)=><div key={p.id} style={{borderBottom:'1px solid #dce4e9',padding:'8px 0'}}><div>Version {p.version} {i===0?'· Latest':''} · {new Date(p.created_at).toLocaleDateString()}</div><p className="muted">Scope: {p.scopeSigned?(demo?'Demo signed':'Signed'):'Unsigned'} {p.specialOrderRequired&&<>· Special order: {p.specialOrderSigned?(demo?'Demo signed':'Signed'):'Unsigned'} </>}· Contract: {p.contractSigned?(demo?'Demo signed':'Signed'):'Unsigned'}</p>{demo?<a href={'/customer-document?demo=estimate&packet='+encodeURIComponent(p.id)} target="_blank" rel="noreferrer">Preview demo signing <ExternalLink size={12}/></a>:<button type="button" className="outline" onClick={()=>void exportRecord(p.id)}>Export version and audit record</button>}</div>)}</div>}
   </>:!error?<p className="muted">Loading agreement drafts…</p>:<button className="outline" type="button" onClick={()=>void load()}>Retry</button>}
  </>}
 </section>;
}
