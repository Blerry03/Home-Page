'use client';
import {recordDemoBillingSend,sendBillingRequest,validBillingEmail} from '../lib/billing-delivery';
import {RequiredMark,OptionalMark} from './billing-field-marker';
import PropertyPhotos from './property-photos';
import { billingLineTotals, billingDocumentTotal, validateBillingDates } from '../lib/billing-money';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import type {Document,Client,Property} from '../lib/data';
const db=process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY):null;
type Item={id:string;organization_id:string;document_id:string;description:string;item_name?:string|null;quantity:number;unit:string;unit_price:number;tax_rate:number;discount_type?:string;discount_value?:number;catalog_item_id?:string|null;cost_snapshot?:number|null;measurement_snapshot?:Record<string,unknown>|null};
type Catalog={id:string;organization_id:string;name:string;description:string|null;unit:string;unit_price:number;tax_rate:number};
type Payment={id:string;organization_id:string;document_id:string;amount:number;method:string;payment_date:string;reference:string|null;notes:string|null};
const money=(n:number)=>Number(n||0).toLocaleString('en-US',{style:'currency',currency:'USD'});
const today=()=>new Date().toLocaleDateString('en-CA');
const itemTotals=billingLineTotals;
const escapeHtml=(value:unknown)=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
function printableDocument(document:Document,customer:Client|undefined,property:Property|undefined,items:Item[],summary:{subtotal:number;discount:number;tax:number;total:number},paid:number,issued:string,due:string,po:string,terms:string){
 const h=escapeHtml;
 const label=document.kind==='invoice'?'Invoice':'Estimate';
 const address=property?[property.address_line1,[property.city,property.state,property.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', '):'';
 const total=items.length?summary.total:Number(document.amount||0);
 const rows=items.length?items.map(item=>{
  const name=item.item_name||item.description;
  return `<tr><td><strong>${h(name)}</strong>${item.item_name&&item.description?`<div class="detail">${h(item.description)}</div>`:''}</td><td>${h(item.quantity)} ${h(item.unit)}</td><td>${money(item.unit_price)}</td><td>${money(itemTotals(item).total)}</td></tr>`;
 }).join(''):`<tr><td>${h(document.title)}</td><td>1</td><td>${money(total)}</td><td>${money(total)}</td></tr>`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${label} ${h(document.number)}</title><style>
 @page{size:letter;margin:0.6in}*{box-sizing:border-box}body{margin:0;padding:24px;font:14px/1.45 system-ui,sans-serif;color:#23344b}header{border-top:5px solid #24639d;padding:18px 0;border-bottom:1px solid #cbd7e3;display:flex;justify-content:space-between;gap:16px}h1,h2,p{margin:0 0 8px}.brandLogo{width:148px;max-width:100%;height:auto;display:block;margin-bottom:6px}.companyPhone{font-size:12px;color:#46566a}h1{font-size:26px;color:#163c67}h2{font-size:17px}address{font-style:normal;margin:18px 0}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{padding:9px 4px;border-bottom:1px solid #dce5ee;text-align:right;overflow-wrap:anywhere}th:first-child,td:first-child{text-align:left;width:48%}th{color:#163c67}thead{display:table-header-group}tr{break-inside:avoid}.detail,.terms{white-space:pre-wrap;overflow-wrap:anywhere}.detail{color:#46566a}dl{margin:18px 0 18px auto;width:min(100%,280px);break-inside:avoid}dl div{display:flex;justify-content:space-between;gap:8px;padding:4px 0}dd{margin:0}.grand{font-weight:700;border-top:2px solid #24639d}section{margin-top:18px} @media print{body{padding:0}}
 </style></head><body><header><div><img class="brandLogo" src="/jtg-email-logo.png" alt="Just The Guy Gutters &amp; Exteriors"><strong>Just The Guy Gutters &amp; Exteriors</strong><p class="companyPhone">517-885-8953</p></div><div><h1>${label}</h1><p>${h(document.number)}</p><p>Issued ${h(issued)}</p>${due?`<p>${label==='Invoice'?'Due':'Expires'} ${h(due)}</p>`:''}</div></header>
 <address><strong>${h(customer?.name||'')}</strong>${address?`<br>${h(address)}`:''}</address><h2>${h(document.title)}</h2>${po?`<p>Purchase order ${h(po)}</p>`:''}
 <table><thead><tr><th scope="col">Service</th><th scope="col">Quantity</th><th scope="col">Price</th><th scope="col">Line total</th></tr></thead><tbody>${rows}</tbody></table>
 <dl><div><dt>Subtotal</dt><dd>${money(items.length?summary.subtotal:total)}</dd></div>${summary.discount?`<div><dt>Discount</dt><dd>−${money(summary.discount)}</dd></div>`:''}${summary.tax?`<div><dt>Tax</dt><dd>${money(summary.tax)}</dd></div>`:''}<div class="grand"><dt>Total</dt><dd>${money(total)}</dd></div>${label==='Invoice'&&paid>0?`<div><dt>Payments received</dt><dd>${money(paid)}</dd></div><div><dt>Balance due</dt><dd>${money(total-paid)}</dd></div>`:''}</dl>
 ${terms?`<section><h2>Terms</h2><div class="terms">${h(terms)}</div></section>`:''}</body></html>`;
}
export default function BillingStudio({organizationId,documents,clients,properties,selectedDocumentId,hideSelector=false,onConverted,onUpdated,onDemoConvert,onCreateJob,onConnectEmail}:{organizationId:string;documents:Document[];clients:Client[];properties:Property[];selectedDocumentId?:string;hideSelector?:boolean;onConverted:(id:string)=>void;onUpdated:(id:string,patch:Partial<Document>)=>Promise<void>;onDemoConvert:(source:Document,lines:Item[])=>Promise<string>;onCreateJob:(source:Document)=>Promise<void>;onConnectEmail?:()=>void}){
 const [doc,setDoc]=useState(selectedDocumentId||'');const [items,setItems]=useState<Item[]>([]);const [payments,setPayments]=useState<Payment[]>([]);const [catalog,setCatalog]=useState<Catalog[]>([]);
 const [sections,setSections]=useState<string[]>(['bill','details','items']);const [itemOpen,setItemOpen]=useState(false);const [editing,setEditing]=useState<string|null>(null);
 const [name,setName]=useState('');const [description,setDescription]=useState('');const [quantity,setQuantity]=useState('1');const [unit,setUnit]=useState('each');const [price,setPrice]=useState('');const [tax,setTax]=useState('0');const [discount,setDiscount]=useState('0');const [discountType,setDiscountType]=useState('amount');const [saveCatalog,setSaveCatalog]=useState(false);
 const [printOpen,setPrintOpen]=useState(false);
 const [billingLoaded,setBillingLoaded]=useState(false);
 const mutationLock=useRef(false);
 const printFrame=useRef<HTMLIFrameElement>(null);
 const [amount,setAmount]=useState('');const [method,setMethod]=useState('check');const [when,setWhen]=useState(today());const [reference,setReference]=useState('');const [terms,setTerms]=useState('');const [issued,setIssued]=useState(today());const [due,setDue]=useState('');const [po,setPo]=useState('');const [error,setError]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
 const key=`jtg-billing-v06-${organizationId}`;const catalogKey=`jtg-catalog-v08-${organizationId}`;
 const current=documents.find(d=>d.id===doc);const editable=Boolean(current&&current.status==='draft'&&!payments.some(p=>p.document_id===doc));const customer=clients.find(c=>c.id===current?.client_id);const property=properties.find(p=>p.id===current?.property_id);
 const [photoIds,setPhotoIds]=useState<string[]>([]);
 const [recipient,setRecipient]=useState('');
 const demo=!db||organizationId==='demo';
 useEffect(()=>{setRecipient(current?.recipient_email||'');setPhotoIds([])},[doc,current?.recipient_email,current?.property_id]);
 const load=useCallback(async()=>{setBillingLoaded(false);if(demo){const saved=JSON.parse(localStorage.getItem(key)||'{}');setItems(saved.items||[]);setPayments(saved.payments||[]);setCatalog(JSON.parse(localStorage.getItem(catalogKey)||'[]'));setBillingLoaded(true);return;}const [a,b,c]=await Promise.all([db!.from('document_items').select('*').eq('organization_id',organizationId).eq('document_id',doc),db!.from('document_payments').select('*').eq('organization_id',organizationId).eq('document_id',doc),db!.from('billing_catalog').select('*').eq('organization_id',organizationId).order('name')]);if(a.error||b.error||c.error){setError((a.error||b.error||c.error)?.message||'Unable to load billing data. Run upgrade-v0.8.sql.');return;}setItems(a.data||[]);setPayments(b.data||[]);setCatalog(c.data||[]);setBillingLoaded(true)},[organizationId,key,catalogKey,doc,demo]);
 useEffect(()=>{void load()},[load]);
 useEffect(()=>{setTerms(current?.contract_terms||'');setIssued(current?.issue_date||today());setDue((current?.kind==='estimate'?current.expiration_date||current.due_date:current?.due_date)||'');setPo((current as Document&{purchase_order?:string|null})?.purchase_order||'')},[current?.id,current?.contract_terms,current?.issue_date,current?.due_date,current?.expiration_date,current?.purchase_order]);
 const currentItems=items.filter(i=>i.document_id===doc);const currentPayments=payments.filter(p=>p.document_id===doc);
 const sums=useMemo(()=>currentItems.reduce((a,i)=>{const v=itemTotals(i);return {subtotal:a.subtotal+v.base,discount:a.discount+v.discount,tax:a.tax+v.tax,total:a.total+v.total}},{subtotal:0,discount:0,tax:0,total:0}),[currentItems]);
 const total=currentItems.length?sums.total:Number(current?.amount||0);const received=currentPayments.reduce((s,p)=>s+Number(p.amount),0);const remaining=Math.round((total-received)*100)/100;
 const toggle=(s:string)=>setSections(p=>p.includes(s)?p.filter(x=>x!==s):[...p,s]);
 const localSave=(table:'items'|'payments',next:Item[]|Payment[])=>{const result={items:table==='items'?next:items,payments:table==='payments'?next:payments};localStorage.setItem(key,JSON.stringify(result));setItems(result.items as Item[]);setPayments(result.payments as Payment[])};
 function openItem(i?:Item){if(!editable)return;setEditing(i?.id||null);setName(i?.item_name||i?.description||'');setDescription(i?.item_name?i.description:'');setQuantity(String(i?.quantity||1));setUnit(i?.unit||'each');setPrice(i?String(i.unit_price):'');setTax(i?String(i.tax_rate):'0');setDiscount(i?String(i.discount_value||0):'0');setDiscountType(i?.discount_type||'amount');setSaveCatalog(false);setItemOpen(true);setError('')}
 function pickCatalog(id:string){const c=catalog.find(c=>c.id===id);if(c){setName(c.name);setDescription(c.description||'');setPrice(String(c.unit_price));setUnit(c.unit);setTax(String(c.tax_rate))}}
 async function submitItem(e:React.FormEvent){e.preventDefault();setError('');if(mutationLock.current||!billingLoaded)return;if(!editable)return setError('Only unpaid draft documents can be edited. Create a revised document for changes.');const q=Number(quantity),p=Number(price),t=Number(tax),d=Number(discount);if(!current||!name.trim()||![q,p,t,d].every(Number.isFinite)||q<=0||p<0||t<0||t>100||d<0||(discountType==='percent'&&d>100)||(discountType==='amount'&&d>q*p))return setError('Please check the item name, quantity, price, tax and discount.');mutationLock.current=true;setBusy(true);const row={organization_id:organizationId,document_id:doc,item_name:name.trim(),description:description.trim(),quantity:q,unit:unit.trim()||'each',unit_price:p,tax_rate:t,discount_type:discountType,discount_value:d};try{if(db){const query=editing?db.from('document_items').update(row).eq('id',editing).eq('organization_id',organizationId):db.from('document_items').insert(row);const {data:saved,error:e}=await query.select('id').single();if(e||!saved)throw new Error(e?.message||'Line item was not saved.');if(saveCatalog){const {error:ce}=await db.from('billing_catalog').insert({organization_id:organizationId,name:name.trim(),description:description.trim(),unit:row.unit,unit_price:p,tax_rate:t});if(ce)setError('Line item saved, but the reusable catalog entry could not be saved.')}await load();await onUpdated(doc,{})}else{const next=editing?items.map(i=>i.id===editing?{...i,...row}:i):[...items,{...row,id:crypto.randomUUID()}];localSave('items',next);await onUpdated(doc,{amount:billingDocumentTotal(next.filter(i=>i.document_id===doc))});if(saveCatalog){const nextCat=[...catalog,{id:crypto.randomUUID(),organization_id:organizationId,name:name.trim(),description:description.trim(),unit:row.unit,unit_price:p,tax_rate:t}];setCatalog(nextCat);localStorage.setItem(catalogKey,JSON.stringify(nextCat))}}setItemOpen(false);setMessage('Line item saved.')}catch(e){setError(e instanceof Error?e.message:'Unable to save item')}finally{mutationLock.current=false;setBusy(false)}}
 async function saveDetails(){
  if(!current||!billingLoaded||mutationLock.current)return;
  if(!editable)return setError('Only unpaid drafts can be edited.');
  const invalid=validateBillingDates(issued,due);if(invalid)return setError(invalid);
  setError('');mutationLock.current=true;setBusy(true);
  const row={contract_terms:terms,issue_date:issued,due_date:current.kind==='invoice'?due||null:null,expiration_date:current.kind==='estimate'?due||null:null,purchase_order:po||null};
  try{
   if(db){const {data,error:e}=await db.from('documents').update(row).eq('id',current.id).eq('organization_id',organizationId).eq('status','draft').select('id').maybeSingle();if(e||!data)throw new Error(e?.message||'This document changed. Refresh before editing.');}
   await onUpdated(current.id,row);
   setMessage('Document details saved.');
  }catch(e){setError(e instanceof Error?e.message:'Unable to save details')}
  finally{mutationLock.current=false;setBusy(false)}
 }
 async function convertToInvoice(){
  if(!current||current.kind!=='estimate'||current.status!=='approved')return setError('Only an approved estimate can be converted.');
  if(mutationLock.current||!billingLoaded)return;
  if(!confirm('Prepare or reopen the draft invoice for '+current.number+'? Nothing will be sent or charged.'))return;
  mutationLock.current=true;setError('');setBusy(true);
  try{
   if(!db){onConverted(await onDemoConvert(current,currentItems));return;}
   const {data,error:e}=await db.rpc('hq_invoice_from_estimate',{org:organizationId,estimate_id:current.id});
   if(e)throw new Error(e.code==='PGRST202'?'The protected conversion upgrade has not been installed in this test workspace yet. No invoice was created.':e.message);
   if(!data)throw new Error('The invoice was not created.');
   onConverted(data);
  }catch(e){setError(e instanceof Error?e.message:'Unable to convert this estimate.')}
  finally{mutationLock.current=false;setBusy(false)}
 }
 async function prepareJob(){
  if(!current||current.kind!=='estimate'||current.status!=='approved'||mutationLock.current||!billingLoaded)return;
  if(!confirm('Prepare or reopen an internal work order for '+current.number+'? This will not schedule it or contact the customer.'))return;
  mutationLock.current=true;setBusy(true);setError('');
  try{await onCreateJob(current)}catch(e){setError(e instanceof Error?e.message:'Unable to prepare the work order.')}
  finally{mutationLock.current=false;setBusy(false)}
 }
 async function addPayment(e:React.FormEvent){e.preventDefault();setError('');if(mutationLock.current||!billingLoaded)return;if(current?.kind!=='invoice')return setError('Payments can only be recorded against invoices.');if(['paid','void'].includes(current.status))return setError('This invoice is already closed.');const a=Number(amount);if(!doc||!Number.isFinite(a)||a<=0)return setError('Enter a positive payment amount.');if(a>remaining+0.005)return setError('Payment cannot be greater than the remaining invoice balance.');if(reference.trim()&&currentPayments.some(p=>p.reference?.trim().toLowerCase()===reference.trim().toLowerCase()))return setError('A payment with this reference is already recorded.');if(!when)return setError('Choose a payment date.');if(!confirm('Record '+money(a)+' as already received? This does not charge the customer.'))return;mutationLock.current=true;setBusy(true);const row={organization_id:organizationId,document_id:doc,amount:a,method,payment_date:when,reference:reference||null,notes:null};try{if(db){const {data,error:e}=await db.from('document_payments').insert(row).select('id').single();if(e||!data)throw new Error(e?.message||'Payment record was not confirmed.');await load();await onUpdated(doc,{})}else{localSave('payments',[...payments,{...row,id:crypto.randomUUID()}]);if(Math.round(a*100)===Math.round(remaining*100))await onUpdated(doc,{status:'paid'});}setAmount('');setReference('');setMessage('Payment recorded. No card charge was performed.')}catch(e){setError(e instanceof Error?e.message:'Unable to record payment')}finally{mutationLock.current=false;setBusy(false)}}
 async function del(table:'items'|'payments',id:string){if(mutationLock.current||!billingLoaded)return;if(table==='items'&&!editable)return setError('This document is locked.');if(table==='payments')return setError('Payment corrections require an audited adjustment.');if(!confirm('Delete this line item?'))return;mutationLock.current=true;setBusy(true);try{if(db){const {data,error:e}=await db.from('document_items').delete().eq('id',id).eq('organization_id',organizationId).eq('document_id',doc).select('id');if(e||!data?.length)throw new Error(e?.message||'The item was not removed.');await load();await onUpdated(doc,{})}else{const next=items.filter(i=>i.id!==id);localSave('items',next);await onUpdated(doc,{amount:billingDocumentTotal(next.filter(i=>i.document_id===doc))});}}catch(e){setError(e instanceof Error?e.message:'Unable to delete')}finally{mutationLock.current=false;setBusy(false)}}
 async function downloadPdf(){
  if(!current||!db)return;
  setError('');setBusy(true);
  try{
   const {data:{session}}=await db.auth.getSession();
   if(!session)throw new Error('Sign in again to download this document.');
   const response=await fetch('/api/billing/document?id='+encodeURIComponent(current.id),{headers:{Authorization:'Bearer '+session.access_token}});
   if(!response.ok)throw new Error('Could not download the PDF. Try the print preview instead.');
   const url=URL.createObjectURL(await response.blob());
   const link=document.createElement('a');
   const label=current.kind==='invoice'?'Invoice':'Estimate';
   link.href=url;link.download=label+'-'+current.number.replace(/[^\w.-]+/g,'-')+'.pdf';
   link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setError(e instanceof Error?e.message:'Unable to download PDF.');}
  finally{setBusy(false);}
 }
 const sendLock=useRef(false);
 async function sendDocument(){
  if(sendLock.current||busy||!current||!billingLoaded)return;
  setError('');setMessage('');
  const address=recipient.trim();
  if(!validBillingEmail(address))return setError('Enter a valid recipient email under Bill To or Prepared For.');
  if(current.status==='void')return setError('A void document cannot be sent.');
  if(!issued||!currentItems.length)return setError('Add an issue date and at least one line item before sending.');
  if(!window.confirm((demo?'Simulate emailing ':'Email ')+current.number+' to '+address+(photoIds.length?' with '+photoIds.length+' selected photo(s)':'')+'?'+(demo?' No real email will be sent.':' Check Sent mail before retrying uncertain delivery.')))return;
  sendLock.current=true;setBusy(true);
  try{
   if(demo){
    if(editable&&address!==current.recipient_email)await onUpdated(current.id,{recipient_email:address,recipient_contact_id:null});
    recordDemoBillingSend(current.id,address,photoIds);
    setMessage('Test email complete. No real email was sent.');
    return;
   }
   const {data:{session},error:sessionError}=await db!.auth.getSession();
   if(sessionError||!session)throw new Error('Sign in again before sending this document.');
   const datesChanged=editable&&(issued!==current.issue_date||due!==(current.kind==='estimate'?current.expiration_date||current.due_date||'':current.due_date||'')||po!==(current.purchase_order||'')||terms!==(current.contract_terms||''));
   if(editable&&(address!==current.recipient_email||datesChanged)){
    const dateError=validateBillingDates(issued,due);if(dateError)throw Error(dateError);
    const patch={recipient_email:address,...(address!==current.recipient_email?{recipient_contact_id:null}:{}),issue_date:issued,due_date:current.kind==='invoice'?due||null:null,expiration_date:current.kind==='estimate'?due||null:null,purchase_order:po||null,contract_terms:terms};
    const {data,error}=await db!.from('documents').update(patch).eq('id',current.id).eq('organization_id',organizationId).eq('status','draft').select('id').maybeSingle();
    if(error||!data)throw new Error(error?.message||'Draft changed. Reload before sending.');
    await onUpdated(current.id,patch);
   }
   const result=await sendBillingRequest(session.access_token,current.id,address,photoIds);
   const label=current.kind==='invoice'?'Invoice':'Estimate';
   await onUpdated(current.id,{}).catch(()=>{});
   setMessage(result.documentStatusSaved===false?`${label} emailed to ${result.recipient}. The email sent, but HQ could not update its status.`:`${label} emailed to ${result.recipient}.`);
  }catch(e){setError(e instanceof Error?e.message:'Unable to send this document.');}
  finally{sendLock.current=false;setBusy(false);}
 }
 return <section className="panel billingV8"><div className="panelHead"><div><h3>Estimate & Invoice Editor</h3><p className="muted">Manage line items, document details, and recorded payments.</p></div>{current&&<div className="cardActions">{current.kind==='estimate'&&current.status==='approved'&&<button type="button" className="outline" disabled={!billingLoaded||busy} onClick={()=>void prepareJob()}>Prepare / open job</button>}{current.kind==='estimate'&&current.status==='approved'&&<button type="button" className="primary" disabled={!billingLoaded||busy||(!currentItems.length&&!documents.some(d=>d.source_estimate_id===current.id))} onClick={()=>void convertToInvoice()}>{busy?'Converting…':(documents.some(d=>d.source_estimate_id===current.id)?'Open related invoice':'Prepare invoice')}</button>}<button type="button" className="outline" disabled={!billingLoaded||busy} onClick={()=>setPrintOpen(true)}>Preview / Print PDF</button>{db&&<button type="button" className="outline" disabled={!billingLoaded||busy} onClick={downloadPdf}>Download PDF</button>}{billingLoaded&&<button type="button" className="primary" disabled={busy||current.status==='void'} onClick={()=>void sendDocument()}>{busy?'Sending…':demo?'Test send':'Send to customer'}</button>}{!demo&&onConnectEmail&&<button type="button" className="outline" onClick={onConnectEmail}>Connect business email</button>}</div>}</div>
 {error&&<div className="error" role="alert">{error}</div>}{message&&<div className="success" role="status">{message}</div>}
 {printOpen&&current&&<div className="billingOverlay"><div className="billingItemModal" role="dialog" aria-modal="true" aria-label="Customer document preview" style={{width:'min(880px, 96vw)',maxWidth:'none'}}>
  <div className="billingItemHead"><h3>Customer document preview</h3><button type="button" className="outline" onClick={()=>setPrintOpen(false)}>Close</button></div>
  <iframe ref={printFrame} title="Printable customer document" sandbox="allow-same-origin allow-modals" style={{width:'100%',height:'62vh',border:'1px solid #dce5ee'}} srcDoc={printableDocument(current,customer,property,currentItems,sums,received,issued,due,po,terms)}/>
  <div className="billingItemHead"><button type="button" className="primary" onClick={()=>printFrame.current?.contentWindow?.print()}>Print / Save as PDF</button></div>
 </div></div>}
 {!hideSelector&&<label className="billingSelect">Choose an estimate or invoice<select value={doc} onChange={e=>{setDoc(e.target.value);setMessage('');setError('')}}><option value="">Select document…</option>{documents.map(d=><option key={d.id} value={d.id}>{d.kind==='invoice'?'INVOICE':'ESTIMATE'} #{d.number} — {clients.find(c=>c.id===d.client_id)?.name||'Customer'}</option>)}</select></label>}
 {current&&<><div className="billingTitle"><div><span className="billingEyebrow">{current.kind==='invoice'?'INVOICE':'ESTIMATE'} #{current.number}</span><h3>{current.title}</h3></div><span className="pill">{current.status}</span></div>
 {[{id:'from',label:'From',summary:'Just The Guy Gutters & Exteriors'},{id:'bill',label:current.kind==='invoice'?'Bill To':'Prepared For',summary:customer?.name||'Customer'},{id:'details',label:current.kind==='invoice'?'Invoice Details':'Estimate Details',summary:'Dates, reference, contract'},{id:'items',label:'Items & Pricing',summary:`${currentItems.length} line item(s)`},{id:'payments',label:'Deposits & Payments',summary:`${money(received)} received`}].filter(s=>s.id!=='payments'||current.kind==='invoice').map(s=><div className="billingSection" key={s.id}><button type="button" className="billingSectionHeader" onClick={()=>toggle(s.id)} aria-expanded={sections.includes(s.id)}><span className="billingArrow">{sections.includes(s.id)?'▾':'▸'}</span><strong>{s.label}</strong><span className="billingHint">{s.summary}</span></button>{sections.includes(s.id)&&<div className="billingSectionBody">
 {s.id==='from'&&<p><strong>Just The Guy Gutters & Exteriors</strong><br/><span className="muted">Company identity and branding on file</span></p>}
 {s.id==='bill'&&<div className="billingGrid"><p><strong>{customer?.name||'Unknown customer'}</strong><br/>{property?`${property.label} · ${property.address_line1}, ${property.city}, ${property.state} ${property.postal_code}`:'No property attached'}<br/></p><label>Recipient email<RequiredMark/><input type="email" readOnly={!editable} value={recipient} onChange={e=>setRecipient(e.target.value)} placeholder="customer@example.com"/><small>Required to send; draft can be incomplete.</small></label></div>}
 {s.id==='details'&&<><div className="billingGrid"><label>{current.kind==='invoice'?'Invoice':'Estimate'} number<input value={current.number} readOnly/></label><label>Issue date<RequiredMark/><input type="date" disabled={!editable} value={issued} onChange={e=>setIssued(e.target.value)}/></label><label>{current.kind==='invoice'?'Due date':'Expiration date'}<OptionalMark/><input type="date" disabled={!editable} value={due} onChange={e=>setDue(e.target.value)}/></label><label>Purchase order / reference<OptionalMark/><input disabled={!editable} value={po} onChange={e=>setPo(e.target.value)} placeholder="Optional"/></label></div><label>Contract agreement / terms<OptionalMark/><textarea disabled={!editable} rows={4} value={terms} onChange={e=>setTerms(e.target.value)} placeholder="Service agreement and customer terms"/></label>{editable&&<button type="button" className="outline" disabled={busy} onClick={()=>void saveDetails()}>Save document details</button>}{!editable&&<p className="muted">Issued documents and documents with recorded payments are locked. Create a revised draft to change terms or pricing.</p>}<p className="muted">Agreement text is stored internally; signatures and acceptance audit trails are not active.</p></>}
 {s.id==='items'&&<><div className="billingTableWrap"><table className="billingTable"><thead><tr><th>Item</th><th>Price</th><th>Quantity</th><th>Total</th><th></th></tr></thead><tbody>{currentItems.map(i=><tr key={i.id}><td><strong>{i.item_name||i.description}</strong><small>{i.item_name?i.description:''}{i.discount_value?` · Discount: ${i.discount_type==='percent'?i.discount_value+'%':money(Number(i.discount_value))}`:''}{` · Tax: ${i.tax_rate}%`}</small></td><td>{money(Number(i.unit_price))}</td><td>{i.quantity} {i.unit}</td><td><strong>{money(itemTotals(i).total)}</strong></td><td>{editable&&<><button type="button" className="iconBtn" title="Edit item" onClick={()=>openItem(i)}>✎</button><button type="button" className="iconBtn" title="Delete item" onClick={()=>void del('items',i.id)}>×</button></>}</td></tr>)}{!currentItems.length&&<tr><td colSpan={5} className="muted">No line items yet. Add a service below.</td></tr>}</tbody></table></div>{editable&&<button type="button" className="outline" onClick={()=>openItem()}>+ Add Item</button>}<div className="billingTotals"><div><span>Subtotal</span><strong>{money(sums.subtotal)}</strong></div><div><span>Discounts</span><span>−{money(sums.discount)}</span></div><div><span>Tax</span><span>{money(sums.tax)}</span></div><div className="billingGrand"><strong>Total amount</strong><strong>{money(total)}</strong></div></div>{!currentItems.length&&<p className="muted">Until you add line items, the document retains its original entered amount: {money(Number(current.amount))}.</p>}</>}
 {s.id==='payments'&&<><div className="billingTotals"><div><span>Document total</span><strong>{money(total)}</strong></div><div><span>Recorded payments</span><strong>−{money(received)}</strong></div><div className="billingGrand"><strong>Remaining balance</strong><strong>{money(remaining)}</strong></div></div><form className="billingPayment" onSubmit={addPayment}><h4>Record a received payment / deposit</h4><p className="muted">Only record money you've actually received. This does not charge a payment method.</p><div className="billingGrid"><label>Amount ($)<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Method<select value={method} onChange={e=>setMethod(e.target.value)}><option value="cash">Cash</option><option value="check">Check</option><option value="card">Card charged outside HQ</option><option value="other">Other</option></select></label><label>Payment date<input type="date" value={when} onChange={e=>setWhen(e.target.value)}/></label><label>Reference / check number<OptionalMark/><input value={reference} onChange={e=>setReference(e.target.value)}/></label></div><button className="primary" disabled={busy||!billingLoaded||remaining<=0||current.status==='void'||current.status==='paid'}>Record payment</button></form>{currentPayments.map(p=><div className="billingPaymentRow" key={p.id}><span>{money(Number(p.amount))} · {p.method} · {p.payment_date}</span></div>)}<p className="muted">Only record a deposit once. Payment corrections require an audited adjustment.</p></>}
 </div>}</div>)}
 {current.kind==='invoice'&&property&&<PropertyPhotos key={property.id} organizationId={organizationId} propertyId={property.id} selectedIds={photoIds} onSelectionChange={setPhotoIds}/>}
 <p className="billingFootnote">{db?'Send to customer emails the PDF and any selected invoice photos from the business Gmail account.':'Demo mode: documents and recorded payments are stored only in this browser. No real messages or payments are sent.'}</p>
 </>}
 {itemOpen&&<div className="billingOverlay" onClick={()=>setItemOpen(false)}><div className="billingItemModal" role="dialog" aria-modal="true" aria-label={editing?'Edit item':'Add item'} onClick={e=>e.stopPropagation()}><div className="billingItemHead"><h3>{editing?'Edit Item':'Add Item'}</h3><button type="button" className="iconBtn" aria-label="Close" onClick={()=>setItemOpen(false)}>×</button></div><form onSubmit={submitItem} className="billingItemForm"><label>Choose a saved item<OptionalMark/><select defaultValue="" onChange={e=>pickCatalog(e.target.value)}><option value="">New custom item…</option>{catalog.map(c=><option value={c.id} key={c.id}>{c.name} — {money(Number(c.unit_price))}/{c.unit}</option>)}</select></label><label>Name<RequiredMark/><input required maxLength={140} value={name} onChange={e=>setName(e.target.value)} placeholder="6-inch gutter"/></label><label>Description<OptionalMark/><textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Scope of work, materials and installation notes"/></label><div className="billingGrid"><label>Price (tax excluded)<RequiredMark/><input required type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label><label>Tax %<OptionalMark/><input type="number" min="0" max="100" step="0.01" value={tax} onChange={e=>setTax(e.target.value)}/></label><label>Quantity<RequiredMark/><input required type="number" min="0.001" step="0.001" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label><label>Unit<OptionalMark/><input value={unit} onChange={e=>setUnit(e.target.value)} placeholder="each / ft"/></label><label>Discount<OptionalMark/><input type="number" min="0" step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>Discount type<OptionalMark/><select value={discountType} onChange={e=>setDiscountType(e.target.value)}><option value="amount">$ off line item</option><option value="percent">% off line item</option></select></label></div><label className="billingCheck"><input type="checkbox" checked={saveCatalog} onChange={e=>setSaveCatalog(e.target.checked)}/> Save this item to your list for future use</label><div className="billingItemActions"><button type="button" className="outline" onClick={()=>setItemOpen(false)}>Cancel</button><button className="primary" disabled={busy}>{busy?'Saving…':editing?'Save Changes':'Add Item'}</button></div></form></div></div>}
 </section>;
}
