'use client';
import { matchingCustomers } from '../lib/dispatch';
import { billingLineTotals,validateBillingDates } from '../lib/billing-money';
import {type BillingSendResult,validBillingEmail} from '../lib/billing-delivery';
import {RequiredMark,OptionalMark} from './billing-field-marker';
import PropertyPhotos from './property-photos';
import SpecialOrderFields from './special-order-fields';
import BillingSendPanel from './billing-send-panel';
import PreviewGmailSend from './preview-gmail-send';
import ServiceContractText from './service-contract-text';
import {defaultContract} from '../lib/built-in-contract';
import {presentCustomerDocument} from '../lib/customer-document';
import {type SpecialOrderDraft,noSpecialOrder,normalizedSpecialOrder,specialOrderError} from '../lib/special-order';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ChevronDown,ChevronRight,Plus,X,Trash2} from 'lucide-react';
import {createClient} from '@supabase/supabase-js';
import type {Client,Contact,Property,Job} from '../lib/data';

export type DraftItem={id:string;item_name:string;description:string;quantity:number;unit:string;unit_price:number;tax_rate:number;discount_type:'amount'|'percent';discount_value:number;catalog_item_id?:string|null;cost_snapshot?:number|null;measurement_snapshot?:Record<string,unknown>|null};
export type NewDocumentDraft={client_id:string;new_customer_name?:string;new_customer_phone?:string;new_property_street?:string;new_property_city?:string;new_property_zip?:string;property_id:string|null;job_id:string|null;kind:'estimate'|'invoice';number:string;title:string;amount:number;status:'draft';recipient_contact_id:string|null;recipient_email:string;issue_date:string;due_date:string|null;purchase_order:string|null;contract_terms:string;notes:string;items:DraftItem[];show_measurements?:boolean;special_order?:boolean;special_order_details?:string|null;special_order_max_amount?:number|null};
const money=(n:number)=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const line=billingLineTotals;
type CatalogPreset={id:string;name:string;description:string|null;category?:string;unit:string;unit_price:number;tax_rate:number;material_cost?:number|null;labor_cost?:number|null;active?:boolean};
type MeasurementRun={id:string;location:string;length_inches:number;gutter_size:string;gutter_color:string;endcaps:string;notes:string|null};
const billingDb=process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY):null;
const blank=():DraftItem=>({id:crypto.randomUUID(),item_name:'',description:'',quantity:1,unit:'each',unit_price:0,tax_rate:0,discount_type:'amount',discount_value:0});
export default function NewDocumentEditor({kind,clients,contacts,properties,jobs,organizationId,initialClientId='',initialPropertyId='',initialJobId='',draftScope,onCancel,onSave,onSend,onSaved,saving,emailAvailable,workspaceConnected,onConnectEmail}:{kind:'estimate'|'invoice';clients:Client[];contacts:Contact[];properties:Property[];jobs:Job[];organizationId:string;initialClientId?:string;initialPropertyId?:string;initialJobId?:string;draftScope:string;onCancel:()=>void;onSave:(data:NewDocumentDraft)=>Promise<string>;onSend:(id:string,recipient:string,photoIds:string[])=>Promise<BillingSendResult>;onConnectEmail:()=>void;onSaved:(id:string)=>void;saving:boolean;emailAvailable:boolean;workspaceConnected:boolean}){
 const startingProperties=properties.filter(p=>p.client_id===initialClientId);
 const startingProperty=startingProperties.find(p=>p.id===initialPropertyId)||
  (startingProperties.length===1?startingProperties[0]:undefined);
 const startingContacts=contacts.filter(c=>c.client_id===initialClientId&&c.email);
 const startingContact=startingContacts.find(c=>c.role===(kind==='estimate'?'estimates':'billing'))||
  startingContacts.find(c=>c.role==='primary')||startingContacts[0];
 const [clientId,setClientId]=useState(initialClientId);
 const [customerQuery,setCustomerQuery]=useState(()=>clients.find(c=>c.id===initialClientId)?.name||'');
 const newCustomer=!clientId&&Boolean(customerQuery.trim());
 const [phone,setPhone]=useState('');
 const [propertyQuery,setPropertyQuery]=useState(()=>startingProperty?.address_line1||'');
 const [city,setCity]=useState('');
 const [zip,setZip]=useState('');
 const [propertyId,setPropertyId]=useState(()=>startingProperty?.id||'');
 const newProperty=!propertyId&&Boolean(propertyQuery.trim());
 const startingJob=jobs.find(j=>j.id===initialJobId&&j.client_id===initialClientId);
 const [jobId,setJobId]=useState(startingJob?.id||'');
 const [recipientContact,setRecipientContact]=useState(()=>startingContact?.id||'');
 const [email,setEmail]=useState(()=>startingContact?.email||'');
 const [number,setNumber]=useState('');
 const [title,setTitle]=useState(startingJob?.title||'');const [issued,setIssued]=useState(today());const [due,setDue]=useState('');const [po,setPo]=useState('');const [terms,setTerms]=useState('');const [notes,setNotes]=useState('');
 const [items,setItems]=useState<DraftItem[]>([]);const [itemOpen,setItemOpen]=useState(false);const [itemDraft,setItemDraft]=useState<DraftItem>(blank());const [editingId,setEditingId]=useState<string|null>(null);
 const submitting=useRef(false);
 const [sections,setSections]=useState(['customer','details','items']);const [error,setError]=useState('');const [savedDocumentId,setSavedDocumentId]=useState<string|null>(null);const [sentRecipient,setSentRecipient]=useState('');const [sentStatusSaved,setSentStatusSaved]=useState(true);const [packetId,setPacketId]=useState('');
 const [showMeasurements,setShowMeasurements]=useState(false);
 const [specialOrder,setSpecialOrder]=useState<SpecialOrderDraft>(noSpecialOrder);
 const [photoIds,setPhotoIds]=useState<string[]>([]);
 const [simulated,setSimulated]=useState(false);
 useEffect(()=>{setPhotoIds([])},[propertyId,clientId]);
 const [catalog,setCatalog]=useState<CatalogPreset[]>([]);const [measurementRuns,setMeasurementRuns]=useState<MeasurementRun[]>([]);const [catalogError,setCatalogError]=useState('');
 useEffect(()=>{let active=true;(async()=>{if(billingDb&&organizationId!=='demo'){const {data,error}=await billingDb.from('billing_catalog').select('id,name,description,category,unit,unit_price,tax_rate,material_cost,labor_cost,active').eq('organization_id',organizationId).eq('active',true).order('category').order('name');if(active){if(error)setCatalogError('Saved services could not be loaded.');else setCatalog((data||[]) as CatalogPreset[]);}}else{try{const rows=JSON.parse(localStorage.getItem(`jtg-catalog-v08-${organizationId}`)||'[]');if(active)setCatalog(rows.filter((r:CatalogPreset)=>r.active!==false));}catch{}}})();return()=>{active=false}},[organizationId]);
 useEffect(()=>{let active=true;setMeasurementRuns([]);if(jobId&&billingDb&&organizationId!=='demo'){void billingDb.from('measurement_runs').select('id,location,length_inches,gutter_size,gutter_color,endcaps,notes').eq('organization_id',organizationId).eq('job_id',jobId).order('created_at').then(({data,error})=>{if(active){if(error)setCatalogError('Job measurements could not be loaded.');else setMeasurementRuns((data||[]) as MeasurementRun[]);}})}return()=>{active=false}},[jobId,organizationId]);
 const totals=useMemo(()=>items.reduce((s,i)=>{const n=line(i);return {subtotal:s.subtotal+n.base,discount:s.discount+n.discount,tax:s.tax+n.tax,total:s.total+n.total}},{subtotal:0,discount:0,tax:0,total:0}),[items]);
 function changeClient(id:string){
  setClientId(id);setJobId('');setMeasurementRuns([]);setCity('');setZip('');setPhone('');
  const matchingProperties=properties.filter(p=>p.client_id===id);
  const onlyProperty=matchingProperties.length===1?matchingProperties[0]:undefined;
  setPropertyId(onlyProperty?.id||'');setPropertyQuery(onlyProperty?.address_line1||'');
  const matchingContacts=contacts.filter(c=>c.client_id===id&&c.email);
  const contact=matchingContacts.find(c=>c.role===(kind==='estimate'?'estimates':'billing'))||
   matchingContacts.find(c=>c.role==='primary')||matchingContacts[0];
  setRecipientContact(contact?.id||'');setEmail(contact?.email||'');
 }
 const draftKey=`jtg-billing-draft-v1:${draftScope}:${kind}:${initialClientId}:${initialPropertyId}${initialJobId?':job:'+initialJobId:''}`;
 const [draftReady,setDraftReady]=useState(false);
 const [autosaved,setAutosaved]=useState(false);
 useEffect(()=>{
  try{
   const saved=JSON.parse(localStorage.getItem(draftKey)||'null');
   if(saved){
    setClientId(saved.clientId);setCustomerQuery(saved.customerQuery);setPhone(saved.phone);
    setPropertyId(saved.propertyId);setPropertyQuery(saved.propertyQuery);setCity(saved.city);setZip(saved.zip);
    setJobId(saved.jobId);setRecipientContact(saved.recipientContact);setEmail(saved.email);setNumber(saved.number);
    setTitle(saved.title);setIssued(saved.issued);setDue(saved.due);setPo(saved.po);
    setTerms(saved.terms);setNotes(saved.notes);setItems(saved.items);setShowMeasurements(saved.showMeasurements===true);if(kind==='estimate'&&saved.specialOrder&&typeof saved.specialOrder.details==='string')setSpecialOrder(saved.specialOrder);
   }
  }catch{/* Storage may be unavailable. The editor still works. */}
  setDraftReady(true);
 },[draftKey,kind]);
 useEffect(()=>{
  if(!draftReady||savedDocumentId)return;
  try{
   localStorage.setItem(draftKey,JSON.stringify({clientId,customerQuery,phone,propertyId,propertyQuery,city,zip,jobId,recipientContact,email,number,title,issued,due,po,terms,notes,items,specialOrder,showMeasurements}));
   setAutosaved(true);
  }catch{setAutosaved(false);}
 },[draftReady,draftKey,savedDocumentId,clientId,customerQuery,phone,propertyId,propertyQuery,city,zip,jobId,recipientContact,email,number,title,issued,due,po,terms,notes,items,specialOrder,showMeasurements]);
 const duplicateMatches=!clientId?matchingCustomers({clients,contacts,properties,jobs,documents:[]},{name:customerQuery,phone,email}):[];
 const customerMatches=customerQuery.trim()?clients.filter(c=>c.name.toLowerCase().includes(customerQuery.trim().toLowerCase())).slice(0,8):[];
 const propertyMatches=properties.filter(p=>p.client_id===clientId&&
  `${p.label} ${p.address_line1} ${p.city} ${p.postal_code}`.toLowerCase().includes(propertyQuery.trim().toLowerCase())).slice(0,8);
 function chooseCustomer(c:Client){setCustomerQuery(c.name);changeClient(c.id);}
 function typeCustomer(value:string){
  setCustomerQuery(value);
  const matches=clients.filter(c=>c.name.trim().toLowerCase()===value.trim().toLowerCase());
  if(matches.length===1){chooseCustomer(matches[0]);return;}
  if(clientId)changeClient('');
 }
 function editItem(i?:DraftItem){setItemDraft(i?{...i}:blank());setEditingId(i?.id||null);setError('');setItemOpen(true);}
 function applyPreset(id:string){const preset=catalog.find(c=>c.id===id);if(preset)setItemDraft(p=>({...p,item_name:preset.name,description:preset.description||'',unit:preset.unit,unit_price:Number(preset.unit_price),tax_rate:Number(preset.tax_rate||0),catalog_item_id:preset.id,cost_snapshot:(Number(preset.material_cost||0)+Number(preset.labor_cost||0))||null}));}
 function addMeasuredRun(presetId:string){const preset=catalog.find(c=>c.id===presetId);if(!preset||!measurementRuns.length)return;const size=preset.name.match(/5|6/);const runs=size?measurementRuns.filter(r=>r.gutter_size.includes(size[0])):measurementRuns;if(!runs.length){setError('No measured runs match this gutter size. Select the correct service.');return;}const selected=runs;setError('');const inches=selected.reduce((sum,r)=>sum+Number(r.length_inches),0);const quantity=Math.round(inches/12*100)/100;setItemDraft(p=>({...p,item_name:preset.name,description:preset.description||selected.map(r=>`${r.location}: ${(Number(r.length_inches)/12).toFixed(2)} ft · ${r.gutter_size} · ${r.gutter_color}`).join('; '),unit:preset.unit||'ft',quantity,unit_price:Number(preset.unit_price),tax_rate:Number(preset.tax_rate||0),catalog_item_id:preset.id,cost_snapshot:(Number(preset.material_cost||0)+Number(preset.labor_cost||0))||null,measurement_snapshot:{job_id:jobId,runs:selected.map(r=>({id:r.id,location:r.location,length_inches:r.length_inches,gutter_size:r.gutter_size,gutter_color:r.gutter_color,endcaps:r.endcaps}))}}));}
 function addItem(e:React.FormEvent){e.preventDefault();const i=itemDraft;const x=[i.quantity,i.unit_price,i.tax_rate,i.discount_value];if(!i.item_name.trim()||x.some(n=>!Number.isFinite(n))||i.quantity<=0||i.unit_price<0||i.tax_rate<0||i.tax_rate>100||i.discount_value<0||(i.discount_type==='percent'&&i.discount_value>100)||(i.discount_type==='amount'&&i.discount_value>i.quantity*i.unit_price)){setError('Check item name, quantity, price, tax, and discount.');return;}setItems(p=>editingId?p.map(v=>v.id===editingId?i:v):[...p,i]);setItemOpen(false);setError('');}
 const updateItem=(key:keyof DraftItem,value:string)=>setItemDraft(p=>({...p,[key]:['quantity','unit_price','tax_rate','discount_value'].includes(key)?Number(value):value}));
 function buildDraft(forSend=false):NewDocumentDraft|null{
  setError('');
  if(!clientId&&!customerQuery.trim()){setError('Enter a customer name.');return null;}
  if(!clientId&&duplicateMatches.length&&!window.confirm('A matching customer already exists. Create a separate customer record anyway?')){setError('Select the matching customer to reuse their record.');return null;}
  if(newProperty&&(!propertyQuery.trim()||!city.trim())){setError('Enter the street address and city.');return null;}
  if(!items.length){setError('Add at least one line item before saving.');return null;}
  const invalidDate=validateBillingDates(issued,due);if(invalidDate){setError(invalidDate);return null;}
  if((forSend||email.trim())&&!validBillingEmail(email)){setError('Enter a valid recipient email.');return null;}
  const special=kind==='estimate'?normalizedSpecialOrder(specialOrder):noSpecialOrder;const materialsError=specialOrderError(special);if(materialsError){setError(materialsError);return null;}
  return {show_measurements:showMeasurements,...(special.enabled?{special_order:true,special_order_details:special.details,special_order_max_amount:special.maximumAmount}:{}),client_id:clientId,...(newCustomer?{new_customer_name:customerQuery.trim(),new_customer_phone:phone.trim()}:{}),...(newProperty?{new_property_street:propertyQuery.trim(),new_property_city:city.trim(),new_property_zip:zip.trim()}:{}),property_id:propertyId||null,job_id:jobId||null,kind,number:number.trim(),title:title.trim()||items[0].item_name,amount:Math.round(totals.total*100)/100,status:'draft',recipient_contact_id:recipientContact||null,recipient_email:email.trim(),issue_date:issued,due_date:due||null,purchase_order:po.trim()||null,contract_terms:terms,notes,items};
 }
 function clearLocalDraft(){try{localStorage.removeItem(draftKey);}catch{/* The server has the saved copy. */}}
 async function save(e:React.FormEvent){
  e.preventDefault();
  if(savedDocumentId||submitting.current)return;
  const draft=buildDraft();if(!draft)return;
  submitting.current=true;
  try{const id=await onSave(draft);clearLocalDraft();onSaved(id);}
  catch(e){setError(e instanceof Error?e.message:'Unable to save draft');}finally{submitting.current=false;}
 }
 async function sendDraft(){
  if(savedDocumentId||saving||sentRecipient||submitting.current)return;
  const draft=buildDraft(true);if(!draft)return;
  if(kind==='estimate'&&workspaceConnected){submitting.current=true;try{const id=await onSave(draft);setSavedDocumentId(id);clearLocalDraft();setError('Live signing is not connected. Your estimate is saved; no customer email was sent.');}catch(e){setError(e instanceof Error?e.message:'Unable to save the estimate.');}finally{submitting.current=false;}return;}
  if(!window.confirm((workspaceConnected?'Email this ':'Simulate sending this ')+kind+' to '+draft.recipient_email+' for '+money(draft.amount)+(photoIds.length?' with '+photoIds.length+' selected photo(s)':'')+(kind==='estimate'?' including the separate service contract and signature request':'')+'?'))return;
  submitting.current=true;
  try{
   const id=await onSave(draft);
   setSavedDocumentId(id);
   clearLocalDraft(); // A real draft now exists; never recreate it from the local cache.
   const result=await onSend(id,draft.recipient_email,photoIds);
   setSimulated(Boolean(result.simulated));
   setSentRecipient(result.recipient);setPacketId(result.signingPacketId||'');
   setSentStatusSaved(result.documentStatusSaved!==false);
   clearLocalDraft();
  }catch(e){setError(e instanceof Error?e.message:'Unable to send this document.');}finally{submitting.current=false;}
 }
 async function retrySend(){
  if(!savedDocumentId||saving||sentRecipient||submitting.current||(kind==='estimate'&&workspaceConnected))return;
  if(!window.confirm('Before trying again, check Sent mail to make sure the first email did not go out. Send to '+email+' now?'))return;
  submitting.current=true;setError('');
  try{const result=await onSend(savedDocumentId,email.trim(),photoIds);setSimulated(Boolean(result.simulated));setSentRecipient(result.recipient);setPacketId(result.signingPacketId||'');setSentStatusSaved(result.documentStatusSaved!==false);clearLocalDraft();}
  catch(e){setError(e instanceof Error?e.message:'Unable to send this document.');}finally{submitting.current=false;}
 }
 const label=kind==='estimate'?'Estimate':'Invoice';
 const customer=clients.find(client=>client.id===clientId);
 const serviceProperty=properties.find(property=>property.id===propertyId);
 const address=serviceProperty?[serviceProperty.address_line1,[serviceProperty.city,serviceProperty.state,serviceProperty.postal_code].filter(Boolean).join(' ')].join(', '):'';
 const draftContract=kind==='estimate'?defaultContract(presentCustomerDocument({kind,number:number||'Assigned on save',title:title||items[0]?.item_name||'Proposed exterior work',status:'sent',amount:totals.total,issue_date:issued,expiration_date:due,contract_terms:terms,show_measurements:showMeasurements},items,0,customer?.name||customerQuery||'Customer name',address||(newProperty?[propertyQuery,city,'MI',zip].filter(Boolean).join(', '):''))):'';
 const section=(id:string,name:string,sub:string,children:React.ReactNode)=><div className="billingSection" key={id}><button className="billingSectionHeader" type="button" aria-expanded={sections.includes(id)} onClick={()=>setSections(p=>p.includes(id)?p.filter(s=>s!==id):[...p,id])}><span className="billingArrow">{sections.includes(id)?<ChevronDown size={16}/>:<ChevronRight size={16}/>}</span><strong>{name}{id==='items'&&<RequiredMark/>}</strong><span className="billingHint">{sub}</span></button>{sections.includes(id)&&<div className="billingSectionBody">{children}</div>}</div>;
 return <section className="panel billingV8 hqDraft"><div className="panelHead"><div><h3>New {label}</h3><p className="muted">{number||'Number assigned when saved'}</p></div></div>
 {savedDocumentId?<div className="newDocResult" role="status"><span className="billingEyebrow">{sentRecipient?(simulated?'TEST COMPLETE':'SENT'):'DRAFT SAVED'}</span><h3>{sentRecipient?(simulated?`${label} test email complete`:`${label} sent`):`${label} draft saved`}</h3><p>{sentRecipient?(simulated?`The test used ${sentRecipient}. No email was sent.`:`A PDF copy was emailed to ${sentRecipient}.`):`Your draft is saved. Verify the recipient (${email}) before sending.`}</p>{packetId&&<a className="billingSigningLink" href={'/customer-document?demo=estimate&packet='+encodeURIComponent(packetId)} target="_blank" rel="noreferrer">Preview estimate & contract signing ↗</a>}{sentRecipient&&!sentStatusSaved&&<p className="muted">The email went out, but HQ could not update the document status.</p>}{error&&<div className="error" role="alert">{error}</div>}<div className="newDocActions">{sentRecipient?<button type="button" className="primary" onClick={()=>onSaved(savedDocumentId)}>Done</button>:<><button type="button" className="outline" onClick={()=>onSaved(savedDocumentId)}>Open saved draft</button>{workspaceConnected&&kind==='invoice'&&<button type="button" className="outline" onClick={onConnectEmail}>Connect business email</button>}{!(workspaceConnected&&kind==='estimate')&&<button type="button" className="primary" disabled={saving} onClick={()=>void retrySend()}>{saving?'Sending…':'Try sending again'}</button>}</>}</div></div>:<div className="hqDraftLayout"><form id="hqNewDocumentForm" onSubmit={save} className="newDocForm">
 {section('from','From','Just The Guy Gutters & Exteriors',<strong>Just The Guy Gutters & Exteriors</strong>)}
 {section('customer',kind==='estimate'?'Prepared For':'Bill To',customer?.name||'Choose a customer',<div className="billingGrid"><div className="newDocFull"><label>Customer name<RequiredMark/><input type="search" value={customerQuery} onChange={e=>typeCustomer(e.target.value)} placeholder="Type a customer name"/></label>
 {!clientId&&customerMatches.length>0&&<div>{customerMatches.map(c=><button type="button" className="textButton" key={c.id} onClick={()=>chooseCustomer(c)}>{c.name}{c.phone?' · '+c.phone:''}</button>)}</div>}</div>
 <label>Customer phone<OptionalMark/><input type="tel" readOnly={Boolean(clientId)} value={clientId?clients.find(c=>c.id===clientId)?.phone||'':phone} onChange={e=>setPhone(e.target.value)}/></label>
 <div className="newDocFull"><label>Service address<OptionalMark/><input type="search" value={propertyQuery} onChange={e=>{
  const value=e.target.value;
  const matches=properties.filter(p=>p.client_id===clientId&&p.address_line1.trim().toLowerCase()===value.trim().toLowerCase());
  setPropertyQuery(value);setPropertyId(matches.length===1?matches[0].id:'');setJobId('');
 }} placeholder="Type the service address"/></label>
 {!propertyId&&propertyMatches.map(p=><button type="button" className="textButton" key={p.id} onClick={()=>{setPropertyId(p.id);setPropertyQuery(p.address_line1);setJobId('')}}>{p.address_line1}, {p.city}</button>)}
 {propertyId&&<p className="muted">{properties.find(p=>p.id===propertyId)?.city} {properties.find(p=>p.id===propertyId)?.postal_code}</p>}
 {newProperty&&<div className="billingGrid"><label>City (Michigan)<RequiredMark/><input required value={city} onChange={e=>setCity(e.target.value)}/></label><label>ZIP code<OptionalMark/><input value={zip} onChange={e=>setZip(e.target.value)}/></label></div>}
 </div>
 <label>Related job<OptionalMark/><select value={jobId} onChange={e=>setJobId(e.target.value)}><option value="">No job selected</option>{jobs.filter(j=>j.client_id===clientId&&(!propertyId||j.property_id===propertyId)).map(j=><option key={j.id} value={j.id}>{j.title}</option>)}</select></label><label className="newDocFull">{label} recipient email<RequiredMark/><input type="email" value={email} onChange={e=>{const value=e.target.value;setEmail(value);setRecipientContact(contacts.find(c=>c.client_id===clientId&&c.email?.toLowerCase()===value.trim().toLowerCase())?.id||'')}} placeholder="accounting@example.com"/></label>{duplicateMatches.length>0&&<div className="newDocFull hqCaution" role="status"><strong>Possible existing customer</strong><p>Use an existing record to keep their history together.</p>{duplicateMatches.map(({client,reasons})=><button className="outline hqMatchButton" key={client.id} type="button" onClick={()=>chooseCustomer(client)}>{client.name} · {reasons.join(', ')} — use existing</button>)}</div>}</div>)}
 {section('details',label+' details',issued,<div className="billingGrid"><label>{label} Number<OptionalMark/><input value={number} onChange={e=>setNumber(e.target.value)} placeholder="Assigned automatically when saved"/></label><label>Title<OptionalMark/><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Defaults to first line item"/></label><label>Issue date<RequiredMark/><input type="date" required value={issued} onChange={e=>setIssued(e.target.value)}/></label><label>{kind==='estimate'?'Expiration date':'Due date'}<OptionalMark/><input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><label>Purchase order / reference<OptionalMark/><input value={po} onChange={e=>setPo(e.target.value)}/></label></div>)}
 {section('items','Items & Pricing',`${items.length} item(s) · ${money(totals.total)}`,<><div className="billingTableWrap"><table className="billingTable"><thead><tr><th>Item</th><th>Price</th><th>Quantity</th><th>Total</th><th></th></tr></thead><tbody>{items.map(i=><tr key={i.id}><td><strong>{i.item_name}</strong><small>{i.description}{i.discount_value?` · ${i.discount_type==='percent'?i.discount_value+'%':money(i.discount_value)} discount`:''} · Tax {i.tax_rate}%</small></td><td>{money(i.unit_price)}</td><td>{i.quantity} {i.unit}</td><td>{money(line(i).total)}</td><td><button type="button" className="iconBtn" aria-label={`Edit ${i.item_name}`} onClick={()=>editItem(i)}>✎</button><button type="button" className="iconBtn" aria-label={`Remove ${i.item_name}`} onClick={()=>setItems(p=>p.filter(v=>v.id!==i.id))}><Trash2 size={16}/></button></td></tr>)}{!items.length&&<tr><td className="muted" colSpan={5}>Add a line item to start building the {kind}.</td></tr>}</tbody></table></div><button type="button" className="outline" onClick={()=>editItem()}><Plus size={17}/> Add Item</button><div className="billingTotals"><div><span>Subtotal</span><strong>{money(totals.subtotal)}</strong></div><div><span>Discounts</span><strong>−{money(totals.discount)}</strong></div><div><span>Tax</span><strong>{money(totals.tax)}</strong></div><div className="billingGrand"><strong>Total amount</strong><strong>{money(totals.total)}</strong></div></div></>)}
 {section('terms','Terms & notes',terms||notes?'Added':'',<><label>{kind==='estimate'?'Estimate scope acceptance terms':'Invoice terms'}<OptionalMark/><textarea rows={4} value={terms} onChange={e=>setTerms(e.target.value)} placeholder={kind==='estimate'?'Specify only the work included in this estimate. The separate service contract is built in.':'Invoice terms and payment conditions'}/></label><label>Internal notes<OptionalMark/><textarea rows={3} value={notes} onChange={e=>setNotes(e.target.value)}/></label></>)}
 {error&&<div className="error" role="alert">{error}</div>}
 <label style={{display:'flex',alignItems:'center',gap:10,fontWeight:650}}><input type="checkbox" style={{width:'auto'}} checked={showMeasurements} disabled={saving} onChange={e=>setShowMeasurements(e.target.checked)}/>Show footage, quantities &amp; unit prices on customer document<OptionalMark/></label><p className="muted">Leave unchecked for service prices only. Internal measurements and calculations are always saved. Measurements typed into descriptions or terms remain visible.</p>
 {kind==='estimate'&&<SpecialOrderFields value={specialOrder} onChange={setSpecialOrder} disabled={saving}/>}
 {kind==='invoice'&&(propertyId?<PropertyPhotos key={propertyId} organizationId={organizationId} propertyId={propertyId} selectedIds={photoIds} onSelectionChange={setPhotoIds}/>:<p className="muted">Invoice photos (optional): select a saved property, or save the invoice first to add photos to its new property.</p>)}
 <p className="muted"><RequiredMark/> Required to send. Recipient email can be left blank on a draft.</p>
 {kind==='estimate'&&<section className="billingContractPreview" aria-label="Built-in service contract"><strong>Service contract · included automatically {workspaceConnected?'when live signing is configured':'in this preview'}</strong><p>Separate from the estimate scope and price. The customer reviews and signs it separately; you do not need to paste it in every time.</p><details><summary>View standard service contract</summary><ServiceContractText text={draftContract}/></details><p>{workspaceConnected?'The standard draft must be legally reviewed and live signing enabled before use.':'Sample only. The contract must be reviewed before live customer use.'}</p></section>}

 </form>
 <aside className="hqDraftPreview" aria-label="Draft preview">
  <h4>Draft preview</h4>
  <div className="hqDraftSheet">
   <strong>Just The Guy Gutters &amp; Exteriors</strong>
   <h3>{label}</h3>
   <p className="muted">{number} · {issued}</p>
   {due&&<p>{kind==='estimate'?'Expires':'Due'} {due}</p>}
   {(customer||newCustomer)&&<p><strong>{customer?.name||customerQuery}</strong>{(address||newProperty)&&<><br/>{address||[propertyQuery,city,zip].filter(Boolean).join(', ')}</>}</p>}
   {title&&<p><strong>{title}</strong></p>}
   {items.length>0&&<ul>{items.map(item=><li key={item.id}><span>{item.item_name}</span><strong>{money(line(item).total)}</strong></li>)}</ul>}
   <dl>
    <div><dt>Subtotal</dt><dd>{money(totals.subtotal)}</dd></div>
    {totals.discount>0&&<div><dt>Discount</dt><dd>−{money(totals.discount)}</dd></div>}
    {totals.tax>0&&<div><dt>Tax</dt><dd>{money(totals.tax)}</dd></div>}
    <div className="hqDraftTotal"><dt>Total</dt><dd>{money(totals.total)}</dd></div>
   </dl>
   {terms&&<p className="hqDraftTerms">{terms}</p>}
  </div>
 </aside><div className="hqDraftDelivery"> <div className="newDocSecondaryActions">{autosaved&&<small className="muted">Draft kept on this device</small>}<button type="button" className="outline" onClick={onCancel}>Cancel</button><button type="submit" form="hqNewDocumentForm" className="outline" disabled={saving}>{saving?'Saving…':'Save draft'}</button>{workspaceConnected&&!emailAvailable&&kind==='invoice'&&<button className="outline" type="button" onClick={onConnectEmail}>Connect business email</button>}</div>

 <BillingSendPanel kind={kind} recipient={email} simulation={!workspaceConnected} busy={saving} onSend={()=>void sendDraft()} photoCount={photoIds.length} error={error}/>
 {!workspaceConnected&&<PreviewGmailSend invoiceDraftKey={draftKey} recipient={email} disabled={saving} data={{doc:{kind,number:number||'DRAFT-PREVIEW',title,amount:totals.total,issue_date:issued,expiration_date:kind==='estimate'?due:null,due_date:kind==='invoice'?due:null,purchase_order:po,contract_terms:terms,show_measurements:showMeasurements,special_order:kind==='estimate'&&specialOrder.enabled,special_order_details:specialOrder.details,special_order_max_amount:specialOrder.maximumAmount},items,payments:[],client:{name:customer?.name||customerQuery},property:serviceProperty||(newProperty?{address_line1:propertyQuery,city,state:'MI',postal_code:zip}:null)}} photoIds={photoIds} propertyId={propertyId}/>}</div></div>}
 {itemOpen&&<div className="billingOverlay" onClick={()=>setItemOpen(false)}><div className="billingItemModal" role="dialog" aria-modal="true" aria-label={editingId?'Edit Item':'Add Item'} onClick={e=>e.stopPropagation()}><div className="billingItemHead"><h3>{editingId?'Edit Item':'Add Item'}</h3><button type="button" className="iconBtn" onClick={()=>setItemOpen(false)}><X size={20}/></button></div><form className="billingItemForm" onSubmit={addItem}><label>Saved service<OptionalMark/><select value={itemDraft.catalog_item_id||''} onChange={e=>applyPreset(e.target.value)}><option value="">Choose a service or enter custom item</option>{catalog.map(c=><option key={c.id} value={c.id}>{c.category?c.category+' · ':''}{c.name} — {money(Number(c.unit_price))}/{c.unit}</option>)}</select></label>{catalogError&&<small className="muted">{catalogError}</small>}{measurementRuns.length>0&&<label>Use job measurements<OptionalMark/><select defaultValue="" onChange={e=>addMeasuredRun(e.target.value)}><option value="">Select service to price measured gutter runs…</option>{catalog.filter(c=>/gutter/i.test(c.name)&&/ft|foot|feet/i.test(c.unit)).map(c=><option key={c.id} value={c.id}>{c.name} · {measurementRuns.length} run(s)</option>)}</select><small className="muted">Measured runs are captured in the line item snapshot; quantity is total footage rounded to 0.01 ft.</small></label>}<label>Name<RequiredMark/><input autoFocus required value={itemDraft.item_name} onChange={e=>updateItem('item_name',e.target.value)} placeholder="6-inch seamless gutters"/></label><label>Description<OptionalMark/><textarea value={itemDraft.description} onChange={e=>updateItem('description',e.target.value)} rows={3}/></label><div className="billingGrid"><label>Price (tax excluded)<RequiredMark/><input required type="number" min="0" step="0.01" value={itemDraft.unit_price} onChange={e=>updateItem('unit_price',e.target.value)}/></label><label>Tax %<OptionalMark/><input type="number" min="0" max="100" step="0.01" value={itemDraft.tax_rate} onChange={e=>updateItem('tax_rate',e.target.value)}/></label><label>Quantity<RequiredMark/><input required type="number" min="0.001" step="0.001" value={itemDraft.quantity} onChange={e=>updateItem('quantity',e.target.value)}/></label><label>Unit<OptionalMark/><input value={itemDraft.unit} onChange={e=>updateItem('unit',e.target.value)}/></label><label>Discount<OptionalMark/><input type="number" min="0" step="0.01" value={itemDraft.discount_value} onChange={e=>updateItem('discount_value',e.target.value)}/></label><label>Discount type<OptionalMark/><select value={itemDraft.discount_type} onChange={e=>updateItem('discount_type',e.target.value)}><option value="amount">$ amount</option><option value="percent">Percentage</option></select></label></div>{error&&<div className="error">{error}</div>}<div className="billingItemActions"><button type="button" className="outline" onClick={()=>setItemOpen(false)}>Cancel</button><button className="primary">{editingId?'Save Item':'Add Item'}</button></div></form></div></div>}
 </section>;
}
