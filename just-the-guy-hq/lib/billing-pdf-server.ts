import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {billingLineTotals} from './billing-money';
const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const clean=(v:unknown)=>String(v??'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/[^\x20-\x7e\n]/g,'?');

export async function loadBillingDocument(db:SupabaseClient,id:string,organizationId?:string){
 const query=db.from('documents').select('*').eq('id',id);
 if(organizationId)query.eq('organization_id',organizationId);
 const {data:doc,error}=await query.maybeSingle();
 if(error||!doc)return null;
 const [items,payments,client,property]=await Promise.all([
  db.from('document_items').select('*').eq('document_id',id).eq('organization_id',doc.organization_id).order('created_at').order('id'),
  db.from('document_payments').select('amount').eq('document_id',id).eq('organization_id',doc.organization_id),
  db.from('clients').select('name').eq('id',doc.client_id).eq('organization_id',doc.organization_id).single(),
  doc.property_id?db.from('properties').select('address_line1,city,state,postal_code').eq('id',doc.property_id).eq('organization_id',doc.organization_id).eq('client_id',doc.client_id).single():null,
 ]);
 if(items.error||payments.error||client.error||property?.error)throw new Error('Unable to load the complete document.');
 return {doc,items:items.data||[],payments:payments.data||[],client:client.data,property:property?.data};
}
export async function makeBillingPdf(data:NonNullable<Awaited<ReturnType<typeof loadBillingDocument>>>){
 const {doc,items,payments,client,property}=data;
 const out=await PDFDocument.create();
 const regular=await out.embedFont(StandardFonts.Helvetica);
 const bold=await out.embedFont(StandardFonts.HelveticaBold);
 const blue=rgb(0.10,0.28,0.48);
 let page=out.addPage([612,792]),y=738;
 const label=doc.kind==='invoice'?'Invoice':'Estimate';
 out.setTitle(label+' '+clean(doc.number));
 function text(value:unknown,size=11,weight=false){
  const font=weight?bold:regular;
  for(const paragraph of clean(value).split('\n')){
   let line='';
   for(const char of paragraph){
    if(font.widthOfTextAtSize(line+char,size)>512){write(line);line='';}
    line+=char;
   }
   write(line);
  }
  function write(line:string){
   if(y<58){page=out.addPage([612,792]);y=738;}
   page.drawText(line,{x:50,y,size,font,color:blue});
   y-=size+5;
  }
 }
 // The official company mark is a bundled, approved asset; never fetch customer images.
 page.drawRectangle({x:50,y:755,width:512,height:4,color:rgb(0.20,0.55,0.16)});
 try{
  const logo=await out.embedPng(await readFile(path.join(process.cwd(),'public','jtg-email-logo.png')));
  const mark=logo.scaleToFit(154,81);page.drawImage(logo,{x:50,y:y-mark.height,width:mark.width,height:mark.height});
  y-=mark.height+12;
 }catch{/* A missing asset must not prevent the customer from reading the document. */}
 text('Just The Guy Gutters & Exteriors',19,true);
 text('517-885-8953',10);
 text(label+' '+doc.number,16,true);
 if(doc.issue_date)text('Issued '+doc.issue_date);
 const deadline=doc.kind==='invoice'?doc.due_date:doc.expiration_date||doc.due_date;
 if(deadline)text((doc.kind==='invoice'?'Due ':'Expires ')+deadline);
 y-=12;
 text(client?.name,12,true);
 if(property)text([property.address_line1,property.city,property.state,property.postal_code].filter(Boolean).join(', '));
 if(doc.purchase_order)text('Purchase order: '+doc.purchase_order);
 y-=12;text(doc.title,14,true);
 const sum={subtotal:0,discount:0,tax:0,total:0};
 for(const item of items){
  const v=billingLineTotals(item);
  text(item.item_name||item.description,11,true);
  if(item.item_name&&item.description)text(item.description);
  text(item.quantity+' '+item.unit+' at '+money(item.unit_price)+' = '+money(v.total));
  sum.subtotal+=v.base;sum.discount+=v.discount;sum.tax+=v.tax;sum.total+=v.total;
 }
 if(!items.length){sum.subtotal=Number(doc.amount);sum.total=sum.subtotal;}
 y-=12;
 text('Subtotal: '+money(sum.subtotal));
 if(sum.discount)text('Discount: '+money(sum.discount));
 if(sum.tax)text('Tax: '+money(sum.tax));
 text('Total: '+money(sum.total),14,true);
 const paid=payments.reduce((total,payment)=>total+Number(payment.amount),0);
 if(doc.kind==='invoice'&&paid){text('Payments received: '+money(paid));text('Balance due: '+money(sum.total-paid),12,true);}
 if(doc.contract_terms){y-=10;text('Terms',12,true);text(doc.contract_terms);}
 return {bytes:Buffer.from(await out.save()),filename:label+'-'+clean(doc.number).replace(/[^\w.-]+/g,'-')+'.pdf',label};
}
