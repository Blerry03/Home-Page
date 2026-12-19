'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,Bell,CheckCircle2} from 'lucide-react';
import {demoSigningReadKey,readSigningAlerts} from '../lib/signing-alerts';
import {demoPacketKey,demoReceiptsKey} from '../lib/customer-signing-demo';
import styles from './action-center.module.css';
export default function SigningAlerts(){
 const [{alerts,read},setState]=useState<ReturnType<typeof readSigningAlerts>>({alerts:[],read:[]});
 const [expanded,setExpanded]=useState(false);
 useEffect(()=>{
  const sync=()=>{try{setState(readSigningAlerts(localStorage));}catch{}};
  const onStorage=(e:StorageEvent)=>{if(e.key===null||[demoPacketKey,demoReceiptsKey,demoSigningReadKey].includes(e.key))sync();};
  sync();window.addEventListener('storage',onStorage);window.addEventListener('focus',sync);
  return()=>{window.removeEventListener('storage',onStorage);window.removeEventListener('focus',sync);};
 },[]);
 const count=alerts.filter(a=>!read.includes(a.packetId)).length;
 function markRead(packetId:string){
  try{const latest=readSigningAlerts(localStorage),next=[...new Set([...latest.read,packetId])];localStorage.setItem(demoSigningReadKey,JSON.stringify(next));setState({...latest,read:next});}catch{}
 }
 return <section className={styles.card} aria-label="Signing notifications">
  <div className={styles.head}><span className={styles.miniIcon}><Bell size={20}/></span><div><span className={styles.eyebrow}>TEST WORKSPACE</span><h3>Signing notifications</h3><p aria-live="polite">{count?count+' unread signing '+(count===1?'alert':'alerts'):'No unread signing alerts'}</p></div>{count>0&&<span className={styles.count}>{count}</span>}</div>
  <div className={styles.list}>{(expanded?alerts:alerts.slice(0,3)).map(a=><a key={a.packetId} className={styles.row} style={{textDecoration:'none'}} href={'/customer-document?demo=estimate&packet='+encodeURIComponent(a.packetId)} target="_blank" rel="noopener noreferrer" onClick={()=>markRead(a.packetId)}><span className={styles.statusIcon}><CheckCircle2 size={18}/></span><span className={styles.rowText}><strong>{read.includes(a.packetId)?'':'New · '}Estimate {a.estimateNumber} signed</strong><span>{a.signer} · {a.specialOrder?'Estimate, materials acknowledgment and contract':'Estimate and service contract'}</span><small><time dateTime={a.completedAt}>{new Date(a.completedAt).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})}</time> · View test record</small></span><ArrowUpRight size={16} className={styles.arrow}/></a>)}
  {!alerts.length&&<div className={styles.empty}><span>Finish signing a test estimate and its contract to see an alert here.</span></div>}</div>
  {alerts.length>3&&<button type="button" className={styles.more} onClick={()=>setExpanded(v=>!v)}>{expanded?'Show fewer':'Show all '+alerts.length+' signing alerts'}</button>}
  <p className={styles.footer}>Preview only. Alerts stay in this browser and don’t send emails.</p>
 </section>;
}
