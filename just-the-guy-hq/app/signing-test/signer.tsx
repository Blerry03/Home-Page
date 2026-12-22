'use client';
import {useEffect,useState} from 'react';
import styles from './test.module.css';
type Line={item_name?:string;description?:string;amount:number;quantity?:number;unit?:string;unit_price?:number};
type Step={kind:'scope'|'special_order'|'contract';hash:string;snapshot:{
 consent_text:string;number:string;title?:string;amount?:number;expiration_date?:string;customer_name:string;
 property?:{address_line1:string;city:string;state:string;postal_code:string};
 items?:Line[];scope_terms?:string;contract_text?:string;acknowledgment_text?:string;
 special_order?:{details:string;maximum_amount:number|null};
}};
type Event={kind:Step['kind'];signer_name:string;signed_at:string};
type Result={steps:Step[];events:Event[]};
const labels={scope:'Estimate scope and price',special_order:'Special-order acknowledgment',contract:'Separate service agreement'};
const usd=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
function Content({step}:{step:Step}){
 const s=step.snapshot,p=s.property;
 if(step.kind==='scope')return <><p>{s.title} · Estimate {s.number}</p><p>{s.customer_name}{p?' · '+[p.address_line1,p.city,p.state,p.postal_code].filter(Boolean).join(', '):''}</p>
 {s.expiration_date&&<p>Expires {s.expiration_date}</p>}
 <ul>{s.items?.map((line,i)=><li key={i}><strong>{line.item_name||line.description}</strong>{line.item_name&&line.description&&line.item_name!==line.description?' — '+line.description:''}{line.quantity!==undefined&&<small> · {line.quantity} {line.unit} at {usd(line.unit_price??0)}</small>}<span> {usd(line.amount)}</span></li>)}</ul><p><strong>Total: {usd(s.amount??0)}</strong></p>{s.scope_terms&&<p className={styles.copy}>{s.scope_terms}</p>}</>;
 if(step.kind==='special_order')return <><p>{s.special_order?.details}</p>{s.special_order?.maximum_amount!=null&&<p>Disclosed maximum: {usd(s.special_order.maximum_amount)}</p>}<p>{s.acknowledgment_text}</p></>;
 return <p className={styles.copy}>{s.contract_text}</p>;
}

async function call(payload:object){
 const r=await fetch('/api/signing-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'});
 const data=await r.json().catch(()=>null);
 if(!r.ok||!Array.isArray(data?.steps)||!Array.isArray(data?.events))throw Error(data?.error||'Could not load the signing test.');
 return data as Result;
}
export default function TestSigner(){
 const [token,setToken]=useState(''),[data,setData]=useState<Result|null>(null),[name,setName]=useState(''),[consent,setConsent]=useState(false),[busy,setBusy]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  const value=window.location.hash.slice(1);
  if(!value){setError('Open the complete link from your test email.');setBusy(false);return;}
  setToken(value);
  let active=true;
  void call({action:'view',token:value}).then(d=>{if(active){setData(d);setName(d.events[0]?.signer_name??'');}}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});
  return ()=>{active=false;};
 },[]);
 const current=data?.steps.find(s=>!data.events.some(e=>e.kind===s.kind));
 async function sign(e:React.FormEvent){
  e.preventDefault();
  if(!current||busy||!consent)return;
  setBusy(true);setError('');
  try{
   const received=await call({action:'sign',token,kind:current.kind,hash:current.hash,name,consent});
   setData(received);setConsent(false);
  }catch(e){setError(e instanceof Error?e.message:'Could not save the signature.');}
  finally{setBusy(false);}
 }
 return <main className={styles.wrapper}><article className={styles.shell}>
  <header><strong>JUST THE GUY GUTTERS &amp; EXTERIORS</strong><h1>Estimate signing test</h1></header>
  <p className={styles.banner}>Test only. No work or payment is authorized.</p>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {busy&&!data&&<p>Loading the signing packet…</p>}
  {data&&<ol className={styles.progress}>{data.steps.map(s=><li key={s.kind}>{labels[s.kind]} {data.events.some(e=>e.kind===s.kind)?'· Signed':''}</li>)}</ol>}
  {current&&<section className={styles.content} key={current.kind}>
   <h2>{labels[current.kind]}</h2><Content step={current}/>
   <form onSubmit={sign}>
    <label>Type your full name<input autoComplete="name" minLength={2} maxLength={160} required value={name} onChange={e=>setName(e.target.value)}/></label>
    <label className={styles.check}><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/>{current.snapshot.consent_text}</label>
    <button disabled={busy||!consent||name.trim().length<2}>{busy?'Saving…':'Record test signature'}</button>
   </form>
  </section>}
  {data&&!current&&<section className={styles.content}><h2>Test packet signed</h2><p>Saved to the HQ test database. This is a test record, not a customer agreement.</p>
   {data.steps.map(step=>{const event=data.events.find(e=>e.kind===step.kind)!;return <section key={step.kind}><h3>{labels[step.kind]}</h3><Content step={step}/><p>{event.signer_name} · {new Date(event.signed_at).toLocaleString()}</p><p>{step.snapshot.consent_text}</p></section>;})}
   <button onClick={()=>window.print()}>Print or save test copy</button></section>}
 </article></main>;
}
