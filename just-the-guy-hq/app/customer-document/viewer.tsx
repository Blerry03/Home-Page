'use client';
import {useState} from 'react';
import {formatDocumentDate,formatMoney,type CustomerDocument,type IssuedStatus} from '../../lib/customer-document';
import styles from './viewer.module.css';
import DemoSigning,{type DemoViewerChoice} from './demo-signing';
import type {DemoSigningPacketContext,DemoSigningState,SpecialOrderAcknowledgment} from '../../lib/customer-signing-demo';
const statusLabels:Record<IssuedStatus,string>={sent:'Sent',approved:'Approved',declined:'Declined',paid:'Paid'};
export default function CustomerDocumentView({document,demo=false,packetContext,signingInitialState,special}:{document:CustomerDocument|null;demo?:boolean;packetContext?:DemoSigningPacketContext;signingInitialState?:DemoSigningState;special?:SpecialOrderAcknowledgment}){
 const [choice,setChoice]=useState<DemoViewerChoice>(null);
 const kind=document?.kind==='invoice'?'Invoice':'Estimate';
 const status=demo&&choice?choice:document?.status;
 const demoStatuses:Record<Exclude<DemoViewerChoice,null>,string>={estimate_signed:'Demo estimate signed · contract pending',special_order_pending:'Demo estimate signed · materials pending',special_order_declined:'Demo materials acknowledgment declined',approved:'Demo all required documents signed',declined:'Demo estimate declined',contract_declined:'Demo contract declined'};
 const statusText=demo&&choice?demoStatuses[choice]:document?.status?statusLabels[document.status]:'';
 const phone='tel:+15178858953';
 return <main className={styles.root}>
  <header className={styles.brand}><div className={styles.brandInner}><div className={styles.logo}><img src="/jtg-email-logo.png" alt="Just The Guy logo"/></div><span>Just The Guy Gutters and Exteriors</span></div></header>
  <div className={styles.container}>
   {demo&&<aside className={styles.demo}>Demo preview · Sample customer and work details. No real action or payment is processed.</aside>}
   {!document?<section className={styles.empty}><h1>Document unavailable</h1><p>{demo?'This demo signing packet may not have been prepared in this browser. Open the packet from the demo estimate editor in this browser.':'This link may be invalid or expired. Please contact Just The Guy for an updated copy.'}</p><a className={styles.contact} href={phone}>Call (517) 885-8953</a></section>:<>
    <section className={styles.summary}><span className={styles.number}>{kind} #{document.number}</span><h1>{formatMoney(document.kind==='invoice'?document.balance:document.total)}</h1>{document.kind==='invoice'&&<span className={styles.amountLabel}>Balance due</span>}<strong className={styles.deadline}>{document.deadline?((document.kind==='invoice'?'Due Date: ':'Expiration Date: ')+formatDocumentDate(document.deadline)):(document.issued?'Issued: '+formatDocumentDate(document.issued):'')}</strong>{status&&<span className={styles.status} data-status={status}>{statusText}</span>}</section>
    <section className={styles.billTo}><span>Bill To:</span><strong>{document.billTo}</strong>{document.address&&<div>{document.address}</div>}</section>
    <section className={styles.items} aria-label="Estimate or invoice items">
     {document.lines.length?document.lines.map((line,index)=><article key={index} className={styles.item}><h2>{line.name}</h2>{line.description&&<p>{line.description}</p>}<div className={styles.amountRow}><span>{document.showMeasurements!==false&&typeof line.quantity==='number'&&typeof line.unitPrice==='number'?<>{line.quantity}{line.unit&&line.unit!=='each'?' '+line.unit:''} × {formatMoney(line.unitPrice)}</>:null}</span><strong>{formatMoney(line.amount)}</strong></div></article>):<article className={styles.item}><h2>{document.title}</h2><div className={styles.amountRow}><span>{document.showMeasurements===true?<>1 × {formatMoney(document.total)}</>:null}</span><strong>{formatMoney(document.total)}</strong></div></article>}
     <div className={styles.totals}><dl><div><dt>Subtotal</dt><dd>{formatMoney(document.subtotal)}</dd></div>{document.discount>0&&<div><dt>Discount</dt><dd>−{formatMoney(document.discount)}</dd></div>}{document.tax>0&&<div><dt>Tax</dt><dd>{formatMoney(document.tax)}</dd></div>}<div className={styles.total}><dt>Total Amount</dt><dd>{formatMoney(document.total)}</dd></div></dl>
      {document.kind==='estimate'&&document.deposit>0&&<dl className={styles.balance}><div><dt>Deposit required</dt><dd>{formatMoney(document.deposit)}</dd></div></dl>}
      {document.kind==='invoice'&&<dl className={styles.balance}>{document.paid>0&&<div><dt>Payments received</dt><dd>{formatMoney(document.paid)}</dd></div>}<div className={styles.total}><dt>Balance Due</dt><dd>{formatMoney(document.balance)}</dd></div></dl>}
     </div>
    </section>
    {document.terms&&<details className={styles.terms} open><summary>{demo&&document.kind==='estimate'?'Estimate scope & price agreement':'Terms & Conditions'}</summary><p>{document.terms}</p></details>}
    <section className={styles.nextSteps}>
      {demo&&document.kind==='estimate'&&<DemoSigning document={document} onStatusChange={setChoice} packetContext={packetContext} initialState={signingInitialState} special={special}/>}
      {!demo&&document.kind==='estimate'&&<p>To discuss or confirm this estimate, please contact us. This document is read-only.</p>}
      {document.kind==='invoice'&&<p>{demo?'Example invoice. Online payments are not enabled in this preview.':'Questions about your invoice or payment? Contact us directly.'}</p>}
      {!demo&&<a className={styles.contact} href={phone}>Contact Just The Guy</a>}
    </section>
   </>}
   <footer className={styles.footer}>Just The Guy Gutters and Exteriors <span> · </span><a href={phone}>(517) 885-8953</a></footer>
  </div>
 </main>
}
