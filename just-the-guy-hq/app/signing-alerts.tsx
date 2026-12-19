'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,Bell,CheckCircle2,X} from 'lucide-react';
import {demoSigningDismissedKey,demoSigningHref,demoSigningReadKey,readSigningAlerts} from '../lib/signing-alerts';
import {demoPacketKey,demoReceiptsKey} from '../lib/customer-signing-demo';
import styles from './action-center.module.css';
const readEvent='hq:signing-alert-opened';
export function useSigningAlerts(enabled=true){
 const [{alerts,read,records},setState]=useState<ReturnType<typeof readSigningAlerts>>({alerts:[],read:[],records:[],dismissed:[]});
 useEffect(()=>{
  if(!enabled)return;
  const sync=()=>{try{setState(readSigningAlerts(localStorage));}catch{}};
  const onStorage=(e:StorageEvent)=>{if(e.key===null||[demoPacketKey,demoReceiptsKey,demoSigningReadKey,demoSigningDismissedKey].includes(e.key))sync();};
  sync();window.addEventListener('storage',onStorage);window.addEventListener('focus',sync);window.addEventListener(readEvent,sync);
  return()=>{window.removeEventListener('storage',onStorage);window.removeEventListener('focus',sync);window.removeEventListener(readEvent,sync);};
 },[enabled]);
 const count=alerts.filter(a=>!read.includes(a.packetId)).length;
 function markRead(packetId:string){
  try{const latest=readSigningAlerts(localStorage),next=[...new Set([...latest.read,packetId])];localStorage.setItem(demoSigningReadKey,JSON.stringify(next));setState({...latest,read:next});window.dispatchEvent(new Event(readEvent));}catch{}
 }
 function dismiss(packetId:string,restore=false){
  try{const latest=readSigningAlerts(localStorage),ids=new Set(latest.dismissed);if(restore)ids.delete(packetId);else ids.add(packetId);localStorage.setItem(demoSigningDismissedKey,JSON.stringify([...ids]));setState(readSigningAlerts(localStorage));window.dispatchEvent(new Event(readEvent));return true;}catch{return false;}
 }
 return {alerts,read,records,count:enabled?count:0,markRead,dismiss};
}
export default function SigningAlerts(){
 const {alerts,read,records,count,markRead,dismiss}=useSigningAlerts();
 const [expanded,setExpanded]=useState(false),[removed,setRemoved]=useState<{id:string;number:string}|null>(null);
 return <section className={styles.card} aria-label="Signing notifications">
  <div className={styles.head}><span className={styles.miniIcon}><Bell size={20}/></span><div><span className={styles.eyebrow}>TEST WORKSPACE</span><h3>Signing notifications</h3><p aria-live="polite">{count?count+' unread signing '+(count===1?'alert':'alerts'):'No unread signing alerts'}</p></div>{count>0&&<span className={styles.count}>{count}</span>}</div>
  <div className={styles.list}>{(expanded?alerts:alerts.slice(0,3)).map(a=><div key={a.packetId} className={styles.dismissibleRow}><a className={styles.alertRow+' '+styles.row} data-unread={!read.includes(a.packetId)} href={demoSigningHref(a.packetId)} target="_blank" rel="noopener noreferrer" onClick={()=>markRead(a.packetId)}><span className={styles.statusIcon}><CheckCircle2 size={18}/></span><span className={styles.rowText}><strong>{read.includes(a.packetId)?'':'New · '}Estimate {a.estimateNumber} signed</strong><span>{a.signer} · {a.specialOrder?'Estimate, materials acknowledgment and contract':'Estimate and service contract'}</span><small><time dateTime={a.completedAt}>{new Date(a.completedAt).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})}</time> · View test record</small></span><ArrowUpRight size={16} className={styles.arrow}/></a><button type="button" className={styles.dismissAlert} aria-label={'Dismiss notification for estimate '+a.estimateNumber} title="Dismiss notification" onClick={()=>{if(dismiss(a.packetId))setRemoved({id:a.packetId,number:a.estimateNumber});}}><X size={18}/></button></div>)}
  {!alerts.length&&<div className={styles.empty}><span>{records.some(r=>r.phase==='complete')?'You’re caught up. Signed records are still in Signatures.':'Finish signing a test estimate and its contract to see an alert here.'}</span></div>}</div>
  {alerts.length>3&&<button type="button" className={styles.more} onClick={()=>setExpanded(v=>!v)}>{expanded?'Show fewer':'Show all '+alerts.length+' signing alerts'}</button>}
  {removed&&<div className={styles.dismissStatus} role="status">Notification for {removed.number} dismissed. <button type="button" onClick={()=>{if(dismiss(removed.id,true))setRemoved(null)}}>Undo</button></div>}
  <p className={styles.footer}>Preview only. Alerts stay in this browser and don’t send emails.</p>
 </section>;
}
