import {billingLineTotals} from './billing-money.ts';
export type DocumentKind='estimate'|'invoice';
export type IssuedStatus='sent'|'approved'|'declined'|'paid';
export type CustomerLine={name:string;description:string;quantity?:number;unit?:string;unitPrice?:number;amount:number};
export type CustomerDocument={kind:DocumentKind;number:string;title:string;status:IssuedStatus;showMeasurements?:boolean;issued:string;deadline:string;billTo:string;address:string;lines:CustomerLine[];subtotal:number;discount:number;tax:number;total:number;paid:number;balance:number;deposit:number;terms:string};
export const canViewIssuedDocument=(status:unknown):status is IssuedStatus=>['sent','approved','declined','paid'].some(x=>x===status);
export function formatDocumentDate(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return '';
 const parsed=new Date(value+'T12:00:00Z');
 return Number.isFinite(parsed.getTime())?parsed.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}):'';
}
export const formatMoney=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const cents=(n:number)=>Math.round(n*100),fromCents=(n:number)=>n/100;
export type DocumentInput={kind:DocumentKind;number:string;title:string;status:IssuedStatus;show_measurements?:boolean;amount:number;issue_date?:string|null;due_date?:string|null;expiration_date?:string|null;contract_terms?:string|null;deposit_required?:number|null};
type LineInput={item_name?:string|null;description:string;unit:string;quantity:number;unit_price:number;tax_rate:number;discount_type?:string;discount_value?:number};
export function presentCustomerDocument(doc:DocumentInput,lines:LineInput[],paid:number,billTo:string,address:string):CustomerDocument{
 const sum={base:0,discount:0,tax:0,total:0};
 const customerLines=lines.map(line=>{const m=billingLineTotals(line);sum.base+=cents(m.base);sum.discount+=cents(m.discount);sum.tax+=cents(m.tax);sum.total+=cents(m.total);return {name:line.item_name||line.description,description:line.item_name?line.description:'',...(doc.show_measurements===true?{unit:line.unit,quantity:Number(line.quantity),unitPrice:Number(line.unit_price)}:{}),amount:m.total}});
 if(!lines.length){sum.base=sum.total=cents(doc.amount)}
 return {kind:doc.kind,number:doc.number,title:doc.title,status:doc.status,showMeasurements:doc.show_measurements===true,issued:doc.issue_date||'',deadline:(doc.kind==='invoice'?doc.due_date:doc.expiration_date||doc.due_date)||'',billTo,address,lines:customerLines,subtotal:fromCents(sum.base),discount:fromCents(sum.discount),tax:fromCents(sum.tax),total:fromCents(sum.total),paid:fromCents(cents(paid)),balance:fromCents(Math.max(0,sum.total-cents(paid))),deposit:Number(doc.deposit_required||0),terms:doc.contract_terms||''}
}
export function exampleCustomerDocument(kind:DocumentKind,showMeasurements=false):CustomerDocument{
 const bill=kind==='invoice';
 return presentCustomerDocument({kind,show_measurements:showMeasurements,number:bill?'DEMO-002':'DEMO-001',title:'Seamless gutter installation',status:'sent',amount:0,issue_date:'2026-12-18',due_date:'2027-01-17',expiration_date:'2027-01-17',deposit_required:0,contract_terms:'Sample terms: This document covers only the listed work. Any changes or additions will be agreed upon before proceeding. Contact Just The Guy with questions about scheduling or the work described.'},[
  {item_name:'5-inch seamless gutter installation',description:'Remove existing gutter and install new seamless aluminum gutter to the agreed specifications.',quantity:100,unit:'ft',unit_price:12,tax_rate:0},
  {item_name:'Gutter guard installation',description:'Install gutter guards along the new gutter runs.',quantity:100,unit:'ft',unit_price:5,tax_rate:0},
  {item_name:'Downspouts',description:'Install downspouts to direct water away from the foundation.',quantity:4,unit:'each',unit_price:100,tax_rate:0},
 ],bill?500:0,'Sample Customer','123 Example Street, Durand, MI 48429');
}
