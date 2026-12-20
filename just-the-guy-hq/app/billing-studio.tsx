'use client';
import {recordDemoBillingSend,sendBillingRequest,validBillingEmail} from '../lib/billing-delivery';
import {RequiredMark,OptionalMark} from './billing-field-marker';
import PropertyPhotos from './property-photos';
import EstimateAgreements from './estimate-agreements';
import BillingSendPanel from './billing-send-panel';
import PreviewGmailSend from './preview-gmail-send';
import {prepareDemoSigningPacket} from '../lib/built-in-contract';
import SpecialOrderFields from './special-order-fields';
import {type SpecialOrderDraft,specialOrderFromDocument,normalizedSpecialOrder,specialOrderError,specialOrderNotice} from '../lib/special-order';
import {presentCustomerDocument} from '../lib/customer-document';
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
 const invoice=document.kind==='invoice';
 const label=invoice?'Invoice':'Estimate';
 const address=property?[property.address_line1,[property.city,property.state,property.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', '):'';
 const total=items.length?summary.total:Number(document.amount||0);
 const balance=Math.round((total-paid)*100)/100;
 const headline=invoice?(balance<0?'Overpayment recorded':'Balance due'):'Estimate total';
 const amount=invoice?Math.abs(balance):total;
 const rows=items.length?items.map(item=>{
  const values=itemTotals(item);
  const name=item.item_name||item.description;
  return `<article class="item"><div class="itemHeading"><div><h3>${h(name)}</h3>${document.show_measurements===true?`<div class="itemMeta">${h(item.quantity)} ${h(item.unit)} × ${money(item.unit_price)}</div>`:''}</div><div class="lineTotal">${money(values.total)}</div></div>${item.item_name&&item.description?`<p class="detail">${h(item.description)}</p>`:''}${values.discount||values.tax?`<div class="adjustments">${values.discount?`<span>Discount −${money(values.discount)}</span>`:''}${values.tax?`<span>Tax ${money(values.tax)}</span>`:''}</div>`:''}</article>`;
 }).join(''):`<article class="item"><div class="itemHeading"><div><h3>${h(document.title)}</h3>${document.show_measurements===true?`<div class="itemMeta">1 × ${money(total)}</div>`:''}</div><div class="lineTotal">${money(total)}</div></div></article>`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${label} ${h(document.number)}</title><style>
 @page{size:letter;margin:0.5in}
 :root{color-scheme:light;--navy:#0c204f;--navy-dark:#0c204f;--blue:#1a4e7e;--ink:#243449;--muted:#53647a;--line:#dbe5ee;--paper:#fff;--soft:#f3f7fa}
 *{box-sizing:border-box}
 body{margin:0;background:#eef3f7;padding:18px;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);overflow-wrap:anywhere}
 h1,h2,h3,p{margin:0}strong{font-weight:650}
 .document{max-width:800px;margin:0 auto;background:var(--paper);border:1px solid var(--line);border-radius:16px;overflow:hidden;box-shadow:0 8px 30px #12345612}
 .brandBand{padding:24px 28px;background:var(--navy);border-bottom:4px solid #3275a6;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:20px}
 .brand{display:flex;align-items:center;gap:14px;flex:1;min-width:0}
 .brandLogo{width:128px;max-width:45%;height:auto;display:block;padding:6px;background:#fff;border-radius:8px}
 .companyName{display:block;font-size:15px;line-height:1.35}
 .companyPhone{margin-top:4px;font-size:12px;color:#e7edf6;white-space:nowrap}
 .documentType{font-size:19px;line-height:1.3;color:var(--ink);font-weight:650;letter-spacing:-0.02em;margin-bottom:7px}
 .main{padding:23px 28px 25px}
 .hero{text-align:center;border-bottom:1px solid var(--line);padding:13px 6px 24px;margin-bottom:24px}
 .amountLabel{color:var(--muted);font-weight:650;font-size:12px;letter-spacing:.045em;text-transform:uppercase}
 .amount{font-size:43px;line-height:1.1;color:var(--navy-dark);font-weight:750;letter-spacing:-.035em;font-variant-numeric:tabular-nums;margin:7px 0 5px}
 .amountContext{font-size:13px;color:var(--muted);margin-top:5px}.dueLine{font-size:13px;font-weight:650;color:var(--ink);margin-top:7px}
 .facts{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:20px;padding:0 0 20px;border-bottom:1px solid var(--line)}
 .facts>div{min-width:0}.smallLabel{display:block;font-size:11px;color:var(--muted);font-weight:650;text-transform:uppercase;letter-spacing:.055em;margin-bottom:6px}
 .customer{font-size:16px;font-weight:650;color:var(--navy-dark);font-style:normal}
 .address{font-size:13px;margin:4px 0 0;color:var(--muted);font-style:normal}
 .dates{margin:0;display:grid;gap:5px;font-size:13px}
 .dates div{display:flex;justify-content:space-between;gap:9px}.dates dt{color:var(--muted);font-weight:500;flex:1}.dates dd{margin:0;text-align:right;font-weight:600;max-width:70%}
 section{margin:22px 0 0}h2{font-size:16px;font-weight:700;color:var(--navy-dark);letter-spacing:-.015em}
 .serviceTitle{font-size:15px;color:var(--ink);margin-top:6px}
 .items{display:grid;gap:9px;margin-top:12px}
 .item{border:1px solid var(--line);border-radius:9px;padding:13px 16px;background:#fff;break-inside:avoid}
 .itemHeading{display:flex;justify-content:space-between;align-items:flex-start;gap:14px}
 .itemHeading>div:first-child{min-width:0;flex:1}.item h3{font-size:14px;color:var(--navy-dark);line-height:1.35;font-weight:650}
 .itemMeta{color:var(--muted);font-size:12px;margin-top:3px}
 .lineTotal{flex:none;white-space:nowrap;color:var(--navy-dark);font-weight:700;font-variant-numeric:tabular-nums}
 .detail,.termsText{white-space:pre-wrap;overflow-wrap:anywhere}.detail{color:#45566b;font-size:13px;margin-top:8px}
 .adjustments{display:flex;gap:12px;flex-wrap:wrap;color:var(--muted);font-size:11px;margin-top:8px}
 .totals{margin:18px 0 0 auto;width:min(100%,340px);break-inside:avoid}
 .totals div{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:7px 0;font-size:13px}
 .totals dt{color:var(--muted)}.totals dd{margin:0;white-space:nowrap;font-weight:600;font-variant-numeric:tabular-nums}
 .totals .grand{border-top:1px solid var(--line);margin-top:5px;padding-top:11px}.totals .grand dt,.totals .grand dd{font-weight:750;color:var(--navy-dark);font-size:16px}
 .totals .grand dd{color:#176747}
 .totals .final{background:var(--soft);border:1px solid var(--line);padding:12px;border-radius:8px;margin-top:7px;color:var(--navy-dark);font-weight:700}
 .totals .final dt{color:inherit}.terms{border-top:1px solid var(--line);padding-top:17px}.termsText{font-size:13px;color:#45566b;margin-top:9px}
 .footer{border-top:1px solid var(--line);background:var(--soft);padding:13px 28px;text-align:center;font-size:11px;color:var(--muted)}
 @media screen and (max-width:560px){
 body{padding:8px;font-size:13px}.document{border-radius:11px}.brandBand{padding:16px;gap:12px}.brand{gap:9px}.brandLogo{width:76px}.companyName{font-size:12px}.companyPhone{font-size:11px}.documentType{font-size:18px}
 .main{padding:18px 16px}.hero{padding:9px 0 19px;margin-bottom:19px}.amount{font-size:35px}
 .facts{grid-template-columns:1fr;gap:15px;padding-bottom:16px}.dates{max-width:100%}.item{padding:12px}.itemHeading{gap:9px}.lineTotal{font-size:13px}.footer{padding:12px 16px}
 }
 @media screen and (max-width:355px){.brand{display:block}.brandLogo{max-width:100%;margin-bottom:7px}.itemHeading{flex-wrap:wrap}.lineTotal{margin-left:auto}}
 @media print{
 *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
 body{background:#fff;padding:0;font-size:12px;line-height:1.35}.document{border:0;box-shadow:none;max-width:none;border-radius:0;overflow:visible}
 .brandBand{padding:10px 16px}.brandLogo{width:88px}.companyName{font-size:13px}.main{padding:12px 16px}.hero{padding:4px 4px 12px;margin-bottom:12px}.documentType{font-size:17px;margin-bottom:4px}.amount{font-size:33px;margin:4px 0}.amountContext,.dueLine{margin-top:3px;font-size:12px}
 .facts{padding-bottom:10px;gap:14px;break-inside:avoid}.smallLabel{margin-bottom:4px}.customer{font-size:15px}.dates{gap:3px}.address{margin-top:2px}
 section{margin-top:13px}h2{font-size:15px;break-after:avoid}.serviceTitle{margin-top:3px}.items{display:block;margin-top:7px}.item{margin-bottom:5px;padding:8px 10px}.itemHeading{break-inside:avoid}.itemMeta{margin-top:1px}.detail,.adjustments{margin-top:4px}
 .totals{margin-top:8px}.totals div{padding:3px 0}.totals .grand{padding-top:6px}.totals .final{padding:7px;margin-top:4px}.terms{padding-top:9px}.terms h2{break-after:avoid}.termsText{margin-top:6px}.footer{padding:7px;break-inside:avoid}
 }
 </style></head><body><div class="document"><header class="brandBand"><div class="brand"><img class="brandLogo" src="/jtg-email-logo.png" alt="Just The Guy Gutters &amp; Exteriors"><div><strong class="companyName">Just The Guy<br>Gutters &amp; Exteriors</strong><p class="companyPhone">517-885-8953</p></div></div></header>
 <main class="main"><div class="hero"><h1 class="documentType">${label} ${h(document.number)}</h1><p class="amountLabel">${headline}</p><p class="amount">${money(amount)}</p>${due?`<p class="dueLine">${invoice?'Due date':'Expiration date'}: ${h(due)}</p>`:''}${invoice&&paid>0?`<p class="amountContext">${money(paid)} in recorded payments · ${money(total)} invoice total</p>`:''}</div>
 <div class="facts"><div><span class="smallLabel">${invoice?'Bill to':'Prepared for'}</span><address class="customer">${h(customer?.name||'')}</address>${address?`<p class="address">${h(address)}</p>`:''}</div><div><span class="smallLabel">Document details</span><dl class="dates"><div><dt>Issued</dt><dd>${h(issued)}</dd></div>${due?`<div><dt>${invoice?'Due':'Expires'}</dt><dd>${h(due)}</dd></div>`:''}${po?`<div><dt>Purchase order</dt><dd>${h(po)}</dd></div>`:''}</dl></div></div>
 <section><span class="smallLabel">Service summary</span><h2 class="serviceTitle">${h(document.title)}</h2></section>
 <section><h2>Items &amp; pricing</h2><div class="items">${rows}</div></section>
 <dl class="totals"><div><dt>Subtotal</dt><dd>${money(items.length?summary.subtotal:total)}</dd></div>${summary.discount?`<div><dt>Discount</dt><dd>−${money(summary.discount)}</dd></div>`:''}${summary.tax?`<div><dt>Tax</dt><dd>${money(summary.tax)}</dd></div>`:''}<div class="grand"><dt>${invoice?'Invoice total':'Estimate total'}</dt><dd>${money(total)}</dd></div>${invoice&&paid>0?`<div><dt>Payments received</dt><dd>−${money(paid)}</dd></div><div class="final"><dt>${headline}</dt><dd>${money(amount)}</dd></div>`:''}</dl>
 ${!invoice&&document.special_order?`<section class="terms"><h2>Special-order materials — acknowledgment required</h2><div class="termsText">${h(document.special_order_details||'')}</div>${document.special_order_max_amount!=null?`<p>Disclosed maximum: ${money(Number(document.special_order_max_amount))} (not an automatic charge)</p>`:''}<p class="termsText">${h(specialOrderNotice)}</p><p class="termsText">The separate acknowledgment is not signed by viewing this estimate.</p></section>`:''}
 ${terms?`<section class="terms"><h2>Terms &amp; conditions</h2><div class="termsText">${h(terms)}</div></section>`:''}</main>
 <footer class="footer">Just The Guy Gutters &amp; Exteriors · 517-885-8953</footer></div></body></html>`;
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
 const [preparedPdf,setPreparedPdf]=useState<{snapshot:string;file:File;canShare:boolean}|null>(null);
 const [shareError,setShareError]=useState('');
 const [shareNote,setShareNote]=useState('');
 const shareLock=useRef(false);
 const key=`jtg-billing-v06-${organizationId}`;const catalogKey=`jtg-catalog-v08-${organizationId}`;
 const current=documents.find(d=>d.id===doc);const editable=Boolean(current&&current.status==='draft'&&!payments.some(p=>p.document_id===doc));const customer=clients.find(c=>c.id===current?.client_id);const property=properties.find(p=>p.id===current?.property_id);
 const [specialOrder,setSpecialOrder]=useState<SpecialOrderDraft>(()=>specialOrderFromDocument(current||{}));
 const savedSpecial=current?specialOrderFromDocument(current):specialOrderFromDocument({});
 const specialDirty=JSON.stringify(normalizedSpecialOrder(specialOrder))!==JSON.stringify(savedSpecial);
 const [signingPacketId,setSigningPacketId]=useState('');
 useEffect(()=>{setSigningPacketId('')},[doc]);
 useEffect(()=>{setSpecialOrder(specialOrderFromDocument(current||{}))},[doc,current?.special_order,current?.special_order_details,current?.special_order_max_amount]);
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
   if(db){const {data,error:e}=await db.from('documents').update(row).eq('id',current.id).eq('organization_id',organizationId).eq('status','draft').is('archived_at',null).select('id').maybeSingle();if(e||!data)throw new Error(e?.message||'This document changed. Refresh before editing.');}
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
 const pdfSnapshot=JSON.stringify([current,currentItems,currentPayments,customer?.name,property]);
 useEffect(()=>{setPreparedPdf(null);setShareError('');setShareNote('');},[pdfSnapshot]);
 async function loadSavedPdf(document:Document){
  if(!db)throw new Error('Sign in to prepare a PDF.');
  const {data:{session}}=await db.auth.getSession();
  if(!session)throw new Error('Sign in again to prepare this PDF.');
  const response=await fetch('/api/billing/document?id='+encodeURIComponent(document.id),{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});
  if(!response.ok||!response.headers.get('content-type')?.includes('application/pdf'))throw new Error('Could not prepare the PDF. Try Preview / Print PDF instead.');
  const label=document.kind==='invoice'?'Invoice':'Estimate';
  return new File([await response.blob()],label+'-'+document.number.replace(/[^\w.-]+/g,'-')+'.pdf',{type:'application/pdf'});
 }
 function savePdfFile(file:File){
  const url=URL.createObjectURL(file);
  const link=document.createElement('a');
  link.href=url;link.download=file.name;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 async function downloadPdf(){
  if(!current||!db||busy)return;
  setError('');setBusy(true);
  try{savePdfFile(await loadSavedPdf(current))}
  catch(e){setError(e instanceof Error?e.message:'Unable to download PDF.')}
  finally{setBusy(false);}
 }
 async function prepareMobilePdf(){
  if(!current||!db||busy||!billingLoaded||current.status==='void')return;
  setShareError('');setShareNote('');setPreparedPdf(null);setBusy(true);
  try{
   const file=await loadSavedPdf(current);
   const canShare=typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[file]});
   setPreparedPdf({snapshot:pdfSnapshot,file,canShare});
  }catch(e){setShareError(e instanceof Error?e.message:'Unable to prepare PDF.')}
  finally{setBusy(false);}
 }
 async function openPhoneShare(){
  if(!preparedPdf||preparedPdf.snapshot!==pdfSnapshot||!preparedPdf.canShare||shareLock.current)return;
  shareLock.current=true;setShareError('');setShareNote('');
  try{
   await navigator.share({files:[preparedPdf.file]});
   setPreparedPdf(null);
   setShareNote('HQ does not track whether you sent it from your email app.');
  }catch(e){
   if(!(e instanceof DOMException&&e.name==='AbortError'))setShareError('Could not open your share menu. Download the PDF and attach it manually.');
  }finally{shareLock.current=false;}
 }
 async function saveMeasurements(value:boolean){
  if(!current||!editable||busy||mutationLock.current||!billingLoaded)return;
  setError('');setMessage('');mutationLock.current=true;setBusy(true);
  try{const patch={show_measurements:value};if(!demo){const {data,error}=await db!.from('documents').update(patch).eq('id',current.id).eq('organization_id',organizationId).eq('status','draft').is('archived_at',null).select('id').maybeSingle();if(error||!data)throw Error(error?.message||'Draft changed. Reload and try again.');}await onUpdated(current.id,patch);setMessage('Customer document display saved. Internal pricing is unchanged.');}catch(e){setError(e instanceof Error?e.message:'Unable to save display setting.');}finally{mutationLock.current=false;setBusy(false);}
 }
 async function saveSpecialOrder(){
  if(!current||current.kind!=='estimate'||!editable||busy||mutationLock.current)return;
  const invalid=specialOrderError(specialOrder);if(invalid){setError(invalid);return;}
  const value=normalizedSpecialOrder(specialOrder),patch={special_order:value.enabled,special_order_details:value.enabled?value.details:null,special_order_max_amount:value.enabled?value.maximumAmount:null};
  mutationLock.current=true;setBusy(true);setError('');setMessage('');
  try{
   if(!demo){const {error}=await db!.rpc('hq_save_special_order',{org:organizationId,estimate_id:current.id,special_order:value.enabled,details:patch.special_order_details,maximum_amount:patch.special_order_max_amount});if(error)throw Error(error.message);}
   await onUpdated(current.id,patch);setMessage('Special-order setting saved. No customer was notified.');
  }catch(e){setError(e instanceof Error?e.message:'Unable to save special-order setting.')}finally{mutationLock.current=false;setBusy(false);}
 }
 const sendLock=useRef(false);
 async function sendDocument(){
  if(sendLock.current||busy||!current||!billingLoaded)return;
  setError('');setMessage('');
  const address=recipient.trim();
  if(!validBillingEmail(address))return setError('Enter a valid recipient email under Bill To or Prepared For.');
  if(current.status==='void')return setError('A void document cannot be sent.');
  if(!issued||!currentItems.length)return setError('Add an issue date and at least one line item before sending.');
  const dateError=validateBillingDates(issued,due);if(dateError)return setError(dateError);
  const materials=normalizedSpecialOrder(specialOrder);
  if(current.kind==='estimate'){const invalid=specialOrderError(materials);if(invalid)return setError(invalid);if(!demo&&specialDirty)return setError('Save the special-order setting before sending the estimate PDF.');}
  if(!window.confirm((demo?'Simulate emailing ':'Email ')+current.number+' to '+address+(photoIds.length?' with '+photoIds.length+' selected photo(s)':'')+(current.kind==='estimate'?(demo?' including the separate service contract and signature request':' as a PDF only, without the separate contract or a signature request'):'')+'?'+(demo?' No real email will be sent.':' Check Sent mail before retrying uncertain delivery.')))return;
  sendLock.current=true;setBusy(true);
  try{
   if(demo){
    const patch:Partial<Document>=editable?{recipient_email:address,...(address!==current.recipient_email?{recipient_contact_id:null}:{}),issue_date:issued,due_date:current.kind==='invoice'?due||null:null,expiration_date:current.kind==='estimate'?due||null:null,purchase_order:po||null,contract_terms:terms,...(current.kind==='estimate'?{special_order:materials.enabled,special_order_details:materials.enabled?materials.details:null,special_order_max_amount:materials.enabled?materials.maximumAmount:null}:{})}:{};
    const saved={...current,...patch};
    if(editable)await onUpdated(current.id,patch);
    if(current.kind==='estimate'){
     const snapshot=presentCustomerDocument({...saved,status:'sent'},currentItems,received,customer?.name||'',property?[property.address_line1,property.city,property.state,property.postal_code].filter(Boolean).join(', '):'');
     const packet=prepareDemoSigningPacket(localStorage,saved,snapshot,editable?materials:savedSpecial);
     setSigningPacketId(packet);
    }
    recordDemoBillingSend(current.id,address,photoIds);
    setMessage(current.kind==='estimate'?'Test email complete with the estimate and separate agreement. No real email was sent.':'Test email complete. No real email was sent.');
    return;
   }
   const {data:{session},error:sessionError}=await db!.auth.getSession();
   if(sessionError||!session)throw new Error('Sign in again before sending this document.');
   const datesChanged=editable&&(issued!==current.issue_date||due!==(current.kind==='estimate'?current.expiration_date||current.due_date||'':current.due_date||'')||po!==(current.purchase_order||'')||terms!==(current.contract_terms||''));
   if(editable&&(address!==current.recipient_email||datesChanged)){
    const dateError=validateBillingDates(issued,due);if(dateError)throw Error(dateError);
    const patch={recipient_email:address,...(address!==current.recipient_email?{recipient_contact_id:null}:{}),issue_date:issued,due_date:current.kind==='invoice'?due||null:null,expiration_date:current.kind==='estimate'?due||null:null,purchase_order:po||null,contract_terms:terms};
    const {data,error}=await db!.from('documents').update(patch).eq('id',current.id).eq('organization_id',organizationId).eq('status','draft').is('archived_at',null).select('id').maybeSingle();
    if(error||!data)throw new Error(error?.message||'Draft changed. Reload before sending.');
    await onUpdated(current.id,patch);
   }
   const result=await sendBillingRequest(session.access_token,current.id,address,photoIds,current.kind==='estimate');
   const label=current.kind==='invoice'?'Invoice':'Estimate';
   await onUpdated(current.id,{}).catch(()=>{});
   setMessage(result.documentStatusSaved===false?`${label} emailed to ${result.recipient}. The email sent, but HQ could not update its status.`:`${label} emailed to ${result.recipient}.`);
  }catch(e){setError(e instanceof Error?e.message:'Unable to send this document.');}
  finally{sendLock.current=false;setBusy(false);}
 }
 return <section className="panel billingV8"><div className="panelHead"><div><h3>Estimate & Invoice Editor</h3><p className="muted">Manage line items, document details, and recorded payments.</p></div>{current&&<div className="cardActions">{current.kind==='estimate'&&current.status==='approved'&&<button type="button" className="outline" disabled={!billingLoaded||busy} onClick={()=>void prepareJob()}>Prepare / open job</button>}{current.kind==='estimate'&&current.status==='approved'&&<button type="button" className="primary" disabled={!billingLoaded||busy||(!currentItems.length&&!documents.some(d=>d.source_estimate_id===current.id))} onClick={()=>void convertToInvoice()}>{busy?'Converting…':(documents.some(d=>d.source_estimate_id===current.id)?'Open related invoice':'Prepare invoice')}</button>}<button type="button" className="outline" disabled={!billingLoaded||busy} onClick={()=>setPrintOpen(true)}>Preview / Print PDF</button>{db&&<button type="button" className="outline" disabled={!billingLoaded||busy} onClick={downloadPdf}>Download PDF</button>}{!demo&&onConnectEmail&&<button type="button" className="outline" onClick={onConnectEmail}>Connect business email</button>}</div>}</div>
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
 {s.id==='details'&&<><div className="billingGrid"><label>{current.kind==='invoice'?'Invoice':'Estimate'} number<input value={current.number} readOnly/></label><label>Issue date<RequiredMark/><input type="date" disabled={!editable} value={issued} onChange={e=>setIssued(e.target.value)}/></label><label>{current.kind==='invoice'?'Due date':'Expiration date'}<OptionalMark/><input type="date" disabled={!editable} value={due} onChange={e=>setDue(e.target.value)}/></label><label>Purchase order / reference<OptionalMark/><input disabled={!editable} value={po} onChange={e=>setPo(e.target.value)} placeholder="Optional"/></label></div><label>{current.kind==='estimate'?'Estimate scope acceptance terms':'Invoice terms'}<OptionalMark/><textarea disabled={!editable} rows={4} value={terms} onChange={e=>setTerms(e.target.value)} placeholder={current.kind==='estimate'?'Describe what is included in this estimate; the service contract is separate.':'Invoice notes and payment terms'}/></label>{editable&&<button type="button" className="outline" disabled={busy} onClick={()=>void saveDetails()}>Save document details</button>}{!editable&&<p className="muted">Issued documents and documents with recorded payments are locked. Create a revised draft to change terms or pricing.</p>}<p className="muted">Estimate scope terms and the separate contract are intentionally kept apart.</p></>}
 {s.id==='items'&&<><div className="billingTableWrap"><table className="billingTable"><thead><tr><th>Item</th><th>Price</th><th>Quantity</th><th>Total</th><th></th></tr></thead><tbody>{currentItems.map(i=><tr key={i.id}><td><strong>{i.item_name||i.description}</strong><small>{i.item_name?i.description:''}{i.discount_value?` · Discount: ${i.discount_type==='percent'?i.discount_value+'%':money(Number(i.discount_value))}`:''}{` · Tax: ${i.tax_rate}%`}</small></td><td>{money(Number(i.unit_price))}</td><td>{i.quantity} {i.unit}</td><td><strong>{money(itemTotals(i).total)}</strong></td><td>{editable&&<><button type="button" className="iconBtn" title="Edit item" onClick={()=>openItem(i)}>✎</button><button type="button" className="iconBtn" title="Delete item" onClick={()=>void del('items',i.id)}>×</button></>}</td></tr>)}{!currentItems.length&&<tr><td colSpan={5} className="muted">No line items yet. Add a service below.</td></tr>}</tbody></table></div>{editable&&<button type="button" className="outline" onClick={()=>openItem()}>+ Add Item</button>}<div className="billingTotals"><div><span>Subtotal</span><strong>{money(sums.subtotal)}</strong></div><div><span>Discounts</span><span>−{money(sums.discount)}</span></div><div><span>Tax</span><span>{money(sums.tax)}</span></div><div className="billingGrand"><strong>Total amount</strong><strong>{money(total)}</strong></div></div>{!currentItems.length&&<p className="muted">Until you add line items, the document retains its original entered amount: {money(Number(current.amount))}.</p>}</>}
 {s.id==='payments'&&<><div className="billingTotals"><div><span>Document total</span><strong>{money(total)}</strong></div><div><span>Recorded payments</span><strong>−{money(received)}</strong></div><div className="billingGrand"><strong>Remaining balance</strong><strong>{money(remaining)}</strong></div></div><form className="billingPayment" onSubmit={addPayment}><h4>Record a received payment / deposit</h4><p className="muted">Only record money you've actually received. This does not charge a payment method.</p><div className="billingGrid"><label>Amount ($)<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Method<select value={method} onChange={e=>setMethod(e.target.value)}><option value="cash">Cash</option><option value="check">Check</option><option value="card">Card charged outside HQ</option><option value="other">Other</option></select></label><label>Payment date<input type="date" value={when} onChange={e=>setWhen(e.target.value)}/></label><label>Reference / check number<OptionalMark/><input value={reference} onChange={e=>setReference(e.target.value)}/></label></div><button className="primary" disabled={busy||!billingLoaded||remaining<=0||current.status==='void'||current.status==='paid'}>Record payment</button></form>{currentPayments.map(p=><div className="billingPaymentRow" key={p.id}><span>{money(Number(p.amount))} · {p.method} · {p.payment_date}</span></div>)}<p className="muted">Only record a deposit once. Payment corrections require an audited adjustment.</p></>}
 </div>}</div>)}
 {billingLoaded&&<><label style={{display:'flex',alignItems:'center',gap:10,fontWeight:650}}><input type="checkbox" style={{width:'auto'}} checked={current.show_measurements===true} disabled={!editable||busy} onChange={e=>void saveMeasurements(e.target.checked)}/>Show footage, quantities &amp; unit prices on customer document<OptionalMark/></label><p className="muted">{editable?'Leave unchecked for service prices only. Internal measurements and calculations are always saved. Measurements typed into descriptions or terms remain visible.':'Customer display is locked on issued documents.'}</p></>}
 {current.kind==='estimate'&&billingLoaded&&<><SpecialOrderFields value={specialOrder} onChange={setSpecialOrder} disabled={!editable||busy}/>{editable&&specialDirty&&<button type="button" className="outline" disabled={busy} onClick={()=>void saveSpecialOrder()}>Save special-order setting</button>}</>}
 {current.kind==='estimate'&&billingLoaded&&<EstimateAgreements key={current.id} organizationId={organizationId} estimate={current} lineCount={currentItems.length} hasUnsavedChanges={specialDirty||editable&&(recipient!==current.recipient_email||issued!==current.issue_date&&Boolean(current.issue_date)||terms!==(current.contract_terms||'')||due!==(current.expiration_date||current.due_date||'')||po!==(current.purchase_order||''))} specialOrder={savedSpecial} scopeSnapshot={presentCustomerDocument({...current,status:'sent',contract_terms:current.contract_terms},currentItems,received,customer?.name||'Example customer',property?[property.address_line1,property.city,property.state,property.postal_code].filter(Boolean).join(', '):'')}/>}
 {current.kind==='invoice'&&property&&<PropertyPhotos key={property.id} organizationId={organizationId} propertyId={property.id} selectedIds={photoIds} onSelectionChange={setPhotoIds}/>}

 <BillingSendPanel kind={current.kind} recipient={recipient} simulation={demo} busy={busy} disabled={!billingLoaded||current.status==='void'} onSend={()=>void sendDocument()} photoCount={photoIds.length} error={error} feedback={message} signingLink={signingPacketId?'/customer-document?demo=estimate&packet='+encodeURIComponent(signingPacketId):undefined}/>
 {!demo&&current.status!=='void'&&<section className="billingContractPreview" aria-label="Share a PDF copy">
  <h3>Share a PDF copy</h3>
  <p>Open your phone’s share menu and pick Mail or Gmail. Verify the recipient and choose your business email before sending.</p>
  <p className="muted">Shares the saved PDF only. No e-signature request, payment link, or extra job photos. HQ won’t mark it sent.</p>
  {shareError&&<p className="billingSendError" role="alert">{shareError}</p>}
  {shareNote&&<p className="muted" role="status">{shareNote}</p>}
  {preparedPdf?.snapshot===pdfSnapshot?<div className="cardActions">
   {preparedPdf.canShare&&<button type="button" className="billingSendPrimary" disabled={busy} onClick={()=>void openPhoneShare()}>Open share menu</button>}
   <button type="button" className="outline" disabled={busy} onClick={()=>savePdfFile(preparedPdf.file)}>Download PDF instead</button>
  </div>:<button type="button" className="outline" disabled={!billingLoaded||busy} onClick={()=>void prepareMobilePdf()}>{busy?'Working…':'Prepare PDF to share'}</button>}
 </section>}
 {demo&&billingLoaded&&current.status!=='void'&&<PreviewGmailSend key={current.id} estimateId={current.id} recipient={recipient} disabled={busy} data={{doc:{...current,issue_date:issued,due_date:current.kind==='invoice'?due:null,expiration_date:current.kind==='estimate'?due:null,purchase_order:po,contract_terms:terms,special_order:current.kind==='estimate'&&specialOrder.enabled,special_order_details:specialOrder.details,special_order_max_amount:specialOrder.maximumAmount},items:currentItems,payments:currentPayments,client:customer,property}} photoIds={photoIds} propertyId={current.property_id}/>}
 </>}
 {itemOpen&&<div className="billingOverlay" onClick={()=>setItemOpen(false)}><div className="billingItemModal" role="dialog" aria-modal="true" aria-label={editing?'Edit item':'Add item'} onClick={e=>e.stopPropagation()}><div className="billingItemHead"><h3>{editing?'Edit Item':'Add Item'}</h3><button type="button" className="iconBtn" aria-label="Close" onClick={()=>setItemOpen(false)}>×</button></div><form onSubmit={submitItem} className="billingItemForm"><label>Choose a saved item<OptionalMark/><select defaultValue="" onChange={e=>pickCatalog(e.target.value)}><option value="">New custom item…</option>{catalog.map(c=><option value={c.id} key={c.id}>{c.name} — {money(Number(c.unit_price))}/{c.unit}</option>)}</select></label><label>Name<RequiredMark/><input required maxLength={140} value={name} onChange={e=>setName(e.target.value)} placeholder="6-inch gutter"/></label><label>Description<OptionalMark/><textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Scope of work, materials and installation notes"/></label><div className="billingGrid"><label>Price (tax excluded)<RequiredMark/><input required type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label><label>Tax %<OptionalMark/><input type="number" min="0" max="100" step="0.01" value={tax} onChange={e=>setTax(e.target.value)}/></label><label>Quantity<RequiredMark/><input required type="number" min="0.001" step="0.001" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label><label>Unit<OptionalMark/><input value={unit} onChange={e=>setUnit(e.target.value)} placeholder="each / ft"/></label><label>Discount<OptionalMark/><input type="number" min="0" step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>Discount type<OptionalMark/><select value={discountType} onChange={e=>setDiscountType(e.target.value)}><option value="amount">$ off line item</option><option value="percent">% off line item</option></select></label></div><label className="billingCheck"><input type="checkbox" checked={saveCatalog} onChange={e=>setSaveCatalog(e.target.checked)}/> Save this item to your list for future use</label><div className="billingItemActions"><button type="button" className="outline" onClick={()=>setItemOpen(false)}>Cancel</button><button className="primary" disabled={busy}>{busy?'Saving…':editing?'Save Changes':'Add Item'}</button></div></form></div></div>}
 </section>;
}
