import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {PDFDocument,StandardFonts,rgb,type PDFImage} from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {billingLineTotals} from './billing-money';
import {specialOrderNotice} from './special-order';
const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const clean=(v:unknown)=>String(v??'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/×/g,'x').replace(/½/g,'1/2').replace(/¼/g,'1/4').replace(/¾/g,'3/4').replace(/[^\x20-\x7e\n]/g,'?');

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
 const navy=rgb(.047,.102,.275),ink=rgb(.16,.19,.23),muted=rgb(.37,.42,.47),line=rgb(.88,.90,.92),soft=rgb(.97,.975,.98),green=rgb(.14,.49,.29),white=rgb(1,1,1);
 const label=doc.kind==='invoice'?'Invoice':'Estimate';
 const sum=items.reduce((a,item)=>{const t=billingLineTotals(item);return {subtotal:a.subtotal+t.base,discount:a.discount+t.discount,tax:a.tax+t.tax,total:a.total+t.total}},{subtotal:0,discount:0,tax:0,total:0});
 if(!items.length){sum.subtotal=Number(doc.amount)||0;sum.total=sum.subtotal;}
 const paid=payments.reduce((a,p)=>a+Number(p.amount||0),0),balance=Math.max(0,sum.total-paid);
 const deadline=doc.kind==='invoice'?doc.due_date:doc.expiration_date||doc.due_date;
 const date=(v:unknown)=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return clean(v);return new Date(v+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});};
 let page=out.addPage([612,792]),y=0;
 let logo:PDFImage|undefined;try {logo=await out.embedPng(await readFile(path.join(process.cwd(),'public','jtg-email-logo.png')));}catch{}
 out.setTitle(label+' '+clean(doc.number));
 function draw(text:unknown,x:number,y:number,size:number,weight=false,color=ink){
  page.drawText(clean(text),{x,y,size,font:weight?bold:regular,color});
 }
 function centered(text:string,y:number,size:number,weight=false,color=ink){const f=weight?bold:regular;const value=clean(text);const fit=Math.min(size,520*size/Math.max(1,f.widthOfTextAtSize(value,size)));draw(value,306-f.widthOfTextAtSize(value,fit)/2,y,fit,weight,color);}
 function right(text:string,x:number,y:number,size:number,weight=false,color=ink){const f=weight?bold:regular;draw(text,x-f.widthOfTextAtSize(clean(text),size),y,size,weight,color);}
 function wrap(value:unknown,width:number,size:number,weight=false){
  const f=weight?bold:regular;const result:string[]=[];
  for(const p of clean(value).split('\n')){let row='';for(const word of p.split(/ +/)){if(f.widthOfTextAtSize(row+(row?' ':'')+word,size)<=width){row+=(row?' ':'')+word;continue;}
    if(row){result.push(row);row='';}for(const char of word){if(row&&f.widthOfTextAtSize(row+char,size)>width){result.push(row);row='';}row+=char;}
   }result.push(row);}
  return result;
 }
 function rule(){page.drawLine({start:{x:40,y},end:{x:572,y},color:line,thickness:1});}
 function header(first:boolean){
  const height=first?90:66;
  page.drawRectangle({x:0,y:792-height,width:612,height,color:navy});
  page.drawRectangle({x:0,y:792-height-4,width:612,height:4,color:green});
  if(first&&logo){page.drawRectangle({x:40,y:708,width:124,height:62,color:white});const mark=logo.scaleToFit(112,52);page.drawImage(logo,{x:40+(124-mark.width)/2,y:708+(62-mark.height)/2,width:mark.width,height:mark.height});}
  const x=first&&logo?180:40;
  draw('JUST THE GUY',x,first?742:756,first?20:14,true,white);
  draw('GUTTERS & EXTERIORS',x,first?724:738,first?12:10,false,white);
  right('517-885-8953',572,first?742:752,10,true,white);
  if(first){centered(label+' #'+clean(doc.number),668,17,true,muted);centered(money(doc.kind==='invoice'?balance:sum.total),622,38,true);centered(doc.kind==='invoice'?'BALANCE DUE':'ESTIMATED TOTAL',602,10,true,green);
   const dates=[doc.issue_date?'Issued '+date(doc.issue_date):'',deadline?(doc.kind==='invoice'?'Due ':'Expires ')+date(deadline):''].filter(Boolean).join('    |    ');
   if(dates)centered(dates,579,11,false,muted);y=560;
  }else{right(label+' #'+clean(doc.number),572,737,11,true,white);y=704;}
 }
 function ensure(height:number){if(y-height<70){page=out.addPage([612,792]);header(false);}}
 function text(value:unknown,x=40,size=11,weight=false,color=ink,width=532){
  for(const l of wrap(value,width,size,weight)){ensure(size+6);draw(l,x,y,size,weight,color);y-=size+6;}
 }
 header(true);
 rule();y-=20;text(doc.kind==='invoice'?'BILL TO':'PREPARED FOR',40,9,true,muted);text(client?.name||'Customer',40,14,true);
 if(property)text([property.address_line1,property.city,property.state,property.postal_code].filter(Boolean).join(', '),40,11,false,muted);
 if(doc.purchase_order)text('Reference: '+doc.purchase_order,40,10,false,muted);
 y-=4;ensure(30);rule();y-=15;
 text(doc.title||'Services',40,14,true);y-=5;
 const rows=items.length?items.map(i=>({name:i.item_name||i.description,description:i.item_name?i.description:'',amount:billingLineTotals(i).total,quantity:i.quantity+' '+i.unit+'  x  '+money(Number(i.unit_price)),adjustment:[Number(i.discount_value)?'Discount applied':'',Number(i.tax_rate)?'Tax '+i.tax_rate+'%':''].filter(Boolean).join(' | ')})):[{name:doc.title,description:'',amount:sum.total,quantity:'1 x '+money(sum.total),adjustment:''}];
 for(const row of rows){
  const titleLines=wrap(row.name,390,12,true);
  ensure(Math.min(240,45+titleLines.length*17));
  page.drawRectangle({x:40,y:y-24,width:532,height:23,color:soft});
  draw(titleLines[0]||'Service',50,y-12,12,true);
  right(money(row.amount),562,y-12,12,true);y-=26;
  for(const title of titleLines.slice(1)){ensure(18);draw(title,50,y,12,true);y-=18;}
  if(row.description)text(row.description,50,10,false,ink,512);
  if(doc.show_measurements===true)text(row.quantity,50,10,false,muted,512);if(row.adjustment)text(row.adjustment,50,9,false,muted,512);
  y-=2;rule();y-=8;
 }
 ensure(53+(sum.discount?23:0)+(sum.tax?23:0)+(doc.kind==='invoice'&&paid?46:0));y-=3;
 function amountLine(name:string,value:number,strong=false){
  draw(name,312,y,12,strong,strong?ink:muted);right(money(value),562,y,13,strong,strong?green:ink);y-=20;
 }
 amountLine('Subtotal',sum.subtotal);
 if(sum.discount)amountLine('Discount',-sum.discount);
 if(sum.tax)amountLine('Tax',sum.tax);
 page.drawRectangle({x:298,y:y-12,width:274,height:30,color:soft});
 amountLine('Total',sum.total,true);
 if(doc.kind==='invoice'&&paid){amountLine('Payments received',paid);amountLine('Balance due',balance,true);}
 y-=8;
 if(doc.kind==='estimate'&&doc.special_order===true){ensure(50);rule();y-=17;text('Special-order materials - acknowledgment required',40,13,true);text(doc.special_order_details||'',40,11,false,ink,532);if(doc.special_order_max_amount!=null)text('Disclosed maximum: '+money(Number(doc.special_order_max_amount))+' (not an automatic charge)',40,11,true,ink,532);text(specialOrderNotice,40,10,false,muted,532);text('The separate acknowledgment is not signed by viewing this estimate.',40,10,false,muted,532);y-=8;}
 if(doc.contract_terms){ensure(34);rule();y-=17;text('Terms & Conditions',40,13,true);text(doc.contract_terms,40,11,false,muted,532);}
 for(let index=0;index<out.getPageCount();index++){const p=out.getPage(index);p.drawLine({start:{x:40,y:45},end:{x:572,y:45},color:line,thickness:1});p.drawText('JUST THE GUY  |  517-885-8953',{x:40,y:28,size:9,font:regular,color:muted});const n=(index+1)+' / '+out.getPageCount();p.drawText(n,{x:572-regular.widthOfTextAtSize(n,9),y:28,size:9,font:regular,color:muted});}
 return {bytes:Buffer.from(await out.save()),filename:label+'-'+clean(doc.number).replace(/[^\w.-]+/g,'-')+'.pdf',label};
}
