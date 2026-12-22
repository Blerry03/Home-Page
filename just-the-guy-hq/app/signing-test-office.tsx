'use client';
import {useState} from 'react';
import type {Document} from '../lib/data';
import {signingTestEligible,testTitlePrefix} from '../lib/signing-test-policy';
export default function SigningTestOffice({documents,getToken}:{documents:Document[];getToken:()=>Promise<string|undefined>}){
 const [selection,setSelection]=useState(''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState(''),[err,setErr]=useState('');
 const [testRecipient,setRecipient]=useState(''),[gmailConnected,setConnected]=useState(false);
 const eligible=documents.filter(d=>signingTestEligible(d,testRecipient)),selected=eligible.find(d=>d.id===selection);
 async function check(){
  if(busy)return;
  setBusy(true);setErr('');setFeedback('');
  try{
   const token=await getToken();if(!token)throw Error('Sign in to HQ to check signing setup.');
   const res=await fetch('/api/signing-test',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const result=await res.json().catch(()=>null);
   if(!res.ok||typeof result?.recipient!=='string')throw Error(result?.error||'Could not verify signing setup.');
   setRecipient(result.recipient);setConnected(result.gmailConnected===true);
   if(!result.gmailConnected)setErr('Connect business Gmail in HQ, then check signing setup again.');
  }catch(e){setRecipient('');setConnected(false);setErr(e instanceof Error?e.message:'Could not verify signing setup.');}
  finally{setBusy(false);}
 }
 async function send(e:React.FormEvent){
  e.preventDefault();
  if(!selected||!confirmed||busy||!gmailConnected)return;
  setBusy(true);setErr('');setFeedback('');setConfirmed(false);
  try{
   const token=await getToken();if(!token)throw Error('Sign in to HQ before sending.');
   const res=await fetch('/api/signing-test',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:'send',documentId:selected.id,confirmRecipient:testRecipient})});
   const r=await res.json().catch(()=>null);
   if(!res.ok||r?.sent!==true)throw Error(r?.error||'The signing test email could not be confirmed.');
   setFeedback('Gmail accepted the test email. Open it on your phone to sign. It expires in 24 hours.');
  }catch(e){setErr(e instanceof Error?e.message:'Could not send test.');}
  finally{setBusy(false);}
 }
 return <section className="panel" aria-label="Email signing test">
  <div className="panelHead"><div><span className="eyebrow">PRIVATE PREVIEW</span><h3>Test signing by email</h3><p>Save a draft estimate titled “{testTitlePrefix}Sample” with fake customer details and {testRecipient||'the approved test address'} as recipient. This never sends to a customer and does not change the estimate’s status.</p></div></div>
  <div style={{padding:16}}><button type="button" onClick={()=>void check()} disabled={busy}>Check signing setup</button></div>
  <form onSubmit={send} style={{display:'grid',padding:16,gap:12}}>
   <label>Saved test estimate <select value={selection} onChange={e=>{setSelection(e.target.value);setConfirmed(false);}} required><option value="">Select a draft</option>{eligible.map(d=><option key={d.id} value={d.id}>{d.number} · {d.title}</option>)}</select></label>
   <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={!selected||busy}/> Send a test only to {testRecipient||'the approved test address'}</label>
   <button className="primary" disabled={!gmailConnected||!selected||!confirmed||busy}>{busy?'Sending…':'Send signing test'}</button>
   {err&&<p role="alert">{err}</p>}{feedback&&<p role="status">{feedback}</p>}
  </form>
 </section>;
}
