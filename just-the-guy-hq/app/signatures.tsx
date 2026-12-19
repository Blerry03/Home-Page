'use client';
import {useState} from 'react';
import {ArrowUpRight,FileSignature,Search} from 'lucide-react';
import {useSigningAlerts} from './signing-alerts';
import {demoSigningHref,type SignatureRecord} from '../lib/signing-alerts';
import styles from './action-center.module.css';
const phaseLabel:Record<SignatureRecord['phase'],string>={
 review:'Awaiting signatures','estimate-signing':'Estimate in progress','special-order-signing':'Materials acknowledgment pending','contract-signing':'Contract pending',complete:'Signed','estimate-declined':'Estimate declined','special-order-declined':'Materials acknowledgment declined','contract-declined':'Contract declined'
};
const group=(phase:SignatureRecord['phase'])=>phase==='complete'?'Signed':phase.endsWith('declined')?'Declined':'Pending';
export default function Signatures(){
 const {records}=useSigningAlerts();
 const [filter,setFilter]=useState('All'),[query,setQuery]=useState('');
 const needle=query.trim().toLowerCase(),rows=records.filter(r=>(filter==='All'||group(r.phase)===filter)&&(!needle||[r.estimateNumber,r.title,r.customer,r.signer].some(v=>v?.toLowerCase().includes(needle))));
 return <section className={styles.card} aria-label="Signature records">
  <div className={styles.head}><span className={styles.miniIcon}><FileSignature size={20}/></span><div><span className={styles.eyebrow}>TEST WORKSPACE</span><h3>Signature records</h3><p>Review every test estimate and its separate agreements.</p></div><span className={styles.count}>{records.length}</span></div>
  <label className={styles.signaturesSearch}><Search size={16}/><input aria-label="Search signature records" placeholder="Search estimate number or customer" value={query} onChange={e=>setQuery(e.target.value)}/></label>
  <div className={styles.filters} aria-label="Filter signature records">{['All','Pending','Signed','Declined'].map(v=><button type="button" key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{v}</button>)}</div>
  <div className={styles.list}>{rows.map(r=><a key={r.packetId} className={styles.row+' '+styles.alertRow} href={demoSigningHref(r.packetId)} target="_blank" rel="noopener noreferrer"><span className={styles.statusIcon}><FileSignature size={18}/></span><span className={styles.rowText}><strong>Estimate {r.estimateNumber} · {phaseLabel[r.phase]}</strong><span>{r.signer||r.customer} · {r.title}</span><small>Version {r.version}{r.completedAt?' · Signed '+new Date(r.completedAt).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'}):''} · View test record</small></span><ArrowUpRight size={16} className={styles.arrow}/></a>)}
  {!rows.length&&<div className={styles.empty}><span>{records.length?'No matching signature records.':'Send or simulate a test estimate to start a signing record.'}</span></div>}</div>
  <p className={styles.footer}>Preview only. Dismissing a notification doesn’t remove a record.</p>
 </section>;
}
