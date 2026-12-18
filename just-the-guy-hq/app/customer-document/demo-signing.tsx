'use client';
import {useEffect,useReducer,useState} from 'react';
import {formatMoney,type CustomerDocument} from '../../lib/customer-document';
import {demoSigningReducer,createDemoSigningState,demoSignatureReady,demoReceiptsKey,scopeAgreementText,electronicConsentText,signatureIntentText,demoContractSections,demoAgreementRecord,specialOrderPolicyText,type SpecialOrderAcknowledgment,type DemoSignatureKind,type DemoSigningPacketContext,type DemoSignature,type DemoSigningState} from '../../lib/customer-signing-demo';
import styles from './viewer.module.css';
export type DemoViewerChoice='estimate_signed'|'special_order_pending'|'special_order_declined'|'approved'|'declined'|'contract_declined'|null;
function SignatureReceipt({record}:{record:DemoSignature}){
 const label=record.kind==='estimate'?'Estimate scope and price':record.kind==='special-order'?'Special-order materials acknowledgment':'Separate service contract';
 return <article className={styles.signReceipt}><span className={styles.receiptTag}>DEMO SIGNED</span><h3>{label}</h3><dl><div><dt>Document</dt><dd>{record.documentNumber}</dd></div><div><dt>Typed signature</dt><dd>{record.name}</dd></div><div><dt>Recorded (UTC)</dt><dd><time dateTime={record.signedAt}>{record.signedAt.replace('T',' ').replace('Z',' UTC')}</time></dd></div><div><dt>Consent and intent</dt><dd>Confirmed, demo only</dd></div></dl></article>
}
function SignatureForm({kind,document,onSign,onDecline}:{kind:DemoSignatureKind;document:CustomerDocument;onSign:(name:string,recordsConsent:boolean,signatureConsent:boolean)=>void;onDecline:()=>void}){
 const [name,setName]=useState(''),[records,setRecords]=useState(false),[intent,setIntent]=useState(false);
 const signLabel=kind==='estimate'?'SIGN ESTIMATE (DEMO)':kind==='special-order'?'SIGN MATERIALS ACKNOWLEDGMENT (DEMO)':'SIGN CONTRACT (DEMO)';
 const ready=demoSignatureReady(name,document.billTo,records,intent);
 return <form className={styles.signForm} onSubmit={event=>{event.preventDefault();if(ready)onSign(name,records,intent)}}>
  <label className={styles.signCheck}><input type="checkbox" required checked={records} onChange={e=>setRecords(e.target.checked)}/><span>{electronicConsentText(kind)}</span></label>
  <label className={styles.signName}>Typed signature <span className={styles.signHint}>Type the sample name <strong>{document.billTo}</strong>; do not enter real customer information.</span><input type="text" value={name} onChange={e=>setName(e.target.value)} autoComplete="off" placeholder={document.billTo} maxLength={100} required/></label>
  <label className={styles.signCheck}><input type="checkbox" required checked={intent} onChange={e=>setIntent(e.target.checked)}/><span>{signatureIntentText(kind)}</span></label>
  <div className={styles.buttons}><button className={styles.approve} type="submit" disabled={!ready}>{signLabel}</button><button className={styles.reject} type="button" onClick={onDecline}>DECLINE</button></div>
 </form>
}
export default function DemoSigning({document,onStatusChange,packetContext,initialState,special}:{document:CustomerDocument;onStatusChange:(choice:DemoViewerChoice)=>void;packetContext?:DemoSigningPacketContext;initialState?:DemoSigningState;special?:SpecialOrderAcknowledgment}){
 const acknowledgment=packetContext?.specialOrder||special;
 const specialRequired=Boolean(acknowledgment?.enabled);
 const [state,dispatch]=useReducer(demoSigningReducer,initialState||createDemoSigningState(specialRequired));
 useEffect(()=>{
  const choices:Partial<Record<DemoSigningState['phase'],DemoViewerChoice>>={'special-order-signing':'special_order_pending','special-order-declined':'special_order_declined','contract-signing':'estimate_signed','complete':'approved','estimate-declined':'declined','contract-declined':'contract_declined'};
  onStatusChange(choices[state.phase]||null);
 },[state.phase,onStatusChange]);
 useEffect(()=>{
  if(!packetContext)return;
  try{
   const records=JSON.parse(localStorage.getItem(demoReceiptsKey)||'[]');
   const index:Record<string,unknown>=Array.isArray(records)?Object.fromEntries(records.filter(r=>r&&typeof r.packetId==='string').map(r=>[r.packetId,r])):records&&typeof records==='object'?{...records}:{};
   if(state.phase!=='review')index[packetContext.id]={packetId:packetContext.id,estimateId:packetContext.estimateId,number:packetContext.number,version:packetContext.version,phase:state.phase,estimate:state.estimate,specialOrder:state.specialOrder,contract:state.contract,specialOrderRequired:state.specialOrderRequired};
   else delete index[packetContext.id];
   localStorage.setItem(demoReceiptsKey,JSON.stringify(index));
  }catch{/* Browser-only demo history is optional and must not affect signing simulation. */}
 },[state,packetContext]);
 const sign=(kind:DemoSignatureKind)=>(name:string,recordsConsent:boolean,signatureConsent:boolean)=>dispatch({type:'sign',name,sampleName:document.billTo,recordsConsent,signatureConsent,documentNumber:kind==='estimate'?document.number:kind==='special-order'?'SPECIAL-ORDER-'+document.number:'CONTRACT-'+document.number,signedAt:new Date().toISOString()});
 const reset=()=>dispatch({type:'reset'});
 const download=()=>{const record=demoAgreementRecord(document,state,packetContext,special);if(!record)return;const url=URL.createObjectURL(new Blob([record],{type:'text/plain;charset=utf-8'}));const a=window.document.createElement('a');a.href=url;a.download='DEMO-'+document.number.replace(/[^\w.-]/g,'-')+'-agreement-record.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)};
 return <section className={styles.signing} aria-label="Demo electronic signature process">
  <div className={styles.signHeading}><strong>Review and sign</strong><span>Demo only – no real signature, payment or submission.</span></div>
  <div className={styles.signProgress} data-special={specialRequired}><div data-active={state.phase==='estimate-signing'||state.phase==='review'} data-complete={!!state.estimate}><span>1</span><strong>Estimate scope &amp; price</strong><small>{state.estimate?'Signed in demo':state.phase==='estimate-declined'?'Declined':'Review & sign'}</small></div>{specialRequired&&<div data-active={state.phase==='special-order-signing'} data-complete={!!state.specialOrder}><span>2</span><strong>Special-order materials</strong><small>{state.specialOrder?'Signed in demo':state.phase==='special-order-declined'?'Declined':state.estimate?'Review & sign':'Next step'}</small></div>}<div data-active={state.phase==='contract-signing'} data-complete={!!state.contract}><span>{specialRequired?3:2}</span><strong>Service contract</strong><small>{state.contract?'Signed in demo':state.phase==='contract-declined'?'Declined':state.phase==='contract-signing'?'Review & sign':'Next step'}</small></div></div>

  {state.phase==='review'&&<><p className={styles.demoFeedback}>Approve only the work and price presented in the estimate{specialRequired?', review the special-order materials acknowledgment if applicable,':''} then review the separate service contract before signing it.</p><div className={styles.buttons}><button type="button" className={styles.approve} onClick={()=>dispatch({type:'start'})}>APPROVE &amp; SIGN (DEMO)</button><button type="button" className={styles.reject} onClick={()=>dispatch({type:'decline'})}>REJECT</button></div></>}
  {state.phase==='estimate-signing'&&<div className={styles.signPanel}><h3>1. Sign estimate scope and price</h3><dl className={styles.signDetails}><div><dt>Document</dt><dd>{document.number}</dd></div><div><dt>Estimated total</dt><dd>{formatMoney(document.total)}</dd></div><div><dt>Service property</dt><dd>{document.address}</dd></div></dl><p>{scopeAgreementText}</p><SignatureForm key="estimate" kind="estimate" document={document} onSign={sign('estimate')} onDecline={()=>dispatch({type:'decline'})}/></div>}
  {state.estimate&&<SignatureReceipt record={state.estimate}/>}
  {state.phase==='special-order-signing'&&acknowledgment?.enabled&&<div className={styles.signPanel}><h3>2. Special-order materials acknowledgment</h3><p className={styles.sampleWarning}>Illustrative acknowledgment only. No agreed legal wording, material order, cancellation charge or waiver of rights.</p><dl className={styles.signDetails}><div><dt>Document</dt><dd>SPECIAL-ORDER-{document.number}</dd></div>{typeof acknowledgment.maximumAmount==='number'&&<div><dt>Disclosed maximum</dt><dd>{formatMoney(acknowledgment.maximumAmount)}</dd></div>}</dl><h4>Materials &amp; supplier returnability</h4><div className={styles.packetContract}>{acknowledgment.details}</div>{typeof acknowledgment.maximumAmount==='number'&&<p>The disclosed maximum is {formatMoney(acknowledgment.maximumAmount)}; actual documented nonrecoverable loss may be lower. This is not an addition to the estimate price or an automatic charge.</p>}<p>{specialOrderPolicyText}</p><SignatureForm key="special-order" kind="special-order" document={document} onSign={sign('special-order')} onDecline={()=>dispatch({type:'decline'})}/></div>}
  {state.specialOrder&&<SignatureReceipt record={state.specialOrder}/>}
  {state.phase==='contract-signing'&&<div className={styles.signPanel}><h3>{specialRequired?3:2}. Review separate service contract</h3><p className={styles.sampleWarning}>Illustrative contract outline only. This is not a legal template or approved contract wording and creates no obligation.</p><p>In a real workflow, the company-approved service agreement would be a separate document covering the wider relationship. Review and sign it separately from the estimate.</p>{packetContext?<div className={styles.packetContract}>{packetContext.contractText}</div>:<dl className={styles.contractOutline}>{demoContractSections.map(section=><div key={section.title}><dt>{section.title}</dt><dd>{section.text}</dd></div>)}</dl>}<SignatureForm key="contract" kind="contract" document={document} onSign={sign('contract')} onDecline={()=>dispatch({type:'decline'})}/></div>}
  {state.contract&&<SignatureReceipt record={state.contract}/>}
  {state.phase==='complete'&&<div role="status" className={styles.signSuccess}><strong>{specialRequired?'All three documents signed in this demo.':'Both documents signed in this demo.'}</strong><p>Each signed document shows its own typed signature and UTC timestamp. Nothing was submitted or legally signed; no payment was taken. Any browser-only record is a demonstration, not legal evidence.</p><div className={styles.signRecordActions}><button type="button" className={styles.approve} onClick={download}>Download demo agreement record</button><button type="button" className={styles.resetDemo} onClick={reset}>Restart demo</button></div></div>}
  {state.phase==='estimate-declined'&&<div role="status" className={styles.signNotice}><strong>Estimate declined in demo.</strong><p>No estimate, acknowledgment or contract signature was made.</p><button type="button" className={styles.resetDemo} onClick={reset}>Restart demo</button></div>}
  {state.phase==='special-order-declined'&&<div role="status" className={styles.signNotice}><strong>Special-order acknowledgment declined in demo.</strong><p>The estimate signature remains distinct. The materials acknowledgment and service contract remain unsigned; no completed agreement or material order was submitted.</p><button type="button" className={styles.resetDemo} onClick={reset}>Restart demo</button></div>}
  {state.phase==='contract-declined'&&<div role="status" className={styles.signNotice}><strong>Service contract declined in demo.</strong><p>The estimate signature remains distinct, but the separate contract is unsigned. No completed agreement or actual signature was submitted.</p><button type="button" className={styles.resetDemo} onClick={reset}>Restart demo</button></div>}
 </section>
}
