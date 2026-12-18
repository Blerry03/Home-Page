import type {Metadata} from 'next';
import {admin,verifyDocumentShareToken} from '../../lib/google-server';
import {canViewIssuedDocument,exampleCustomerDocument,presentCustomerDocument,type CustomerDocument,type DocumentInput} from '../../lib/customer-document';
import CustomerDocumentView from './viewer';
import DemoPacketViewer from './demo-packet-viewer';
import {staticSpecialOrder} from '../../lib/customer-signing-demo';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Document | Just The Guy Gutters & Exteriors',robots:{index:false,follow:false},referrer:'no-referrer'};
const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
type Query={demo?:string|string[];id?:string|string[];share?:string|string[];packet?:string|string[];special?:string|string[];footage?:string|string[]};
const one=(v:string|string[]|undefined)=>typeof v==='string'?v:'';
async function getIssued(id:string,share:string):Promise<CustomerDocument|null>{
 if(!uuid.test(id)||!share||!verifyDocumentShareToken(share,id))return null;
 const db=admin();
 // Explicit columns avoid selecting internal notes, contact info or photo metadata.
 const {data:doc,error}=await db.from('documents').select('id,organization_id,client_id,property_id,kind,number,title,amount,status,issue_date,due_date,expiration_date,deposit_required,contract_terms,show_measurements').eq('id',id).in('status',['sent','approved','declined','paid']).maybeSingle();
 if(error||!doc||!canViewIssuedDocument(doc.status)||!['estimate','invoice'].includes(doc.kind))return null;
 const [lines,payments,client,property]=await Promise.all([
  db.from('document_items').select('item_name,description,quantity,unit,unit_price,tax_rate,discount_type,discount_value').eq('organization_id',doc.organization_id).eq('document_id',doc.id).order('created_at').order('id'),
  db.from('document_payments').select('amount').eq('organization_id',doc.organization_id).eq('document_id',doc.id),
  db.from('clients').select('name').eq('organization_id',doc.organization_id).eq('id',doc.client_id).single(),
  doc.property_id?db.from('properties').select('address_line1,city,state,postal_code').eq('organization_id',doc.organization_id).eq('id',doc.property_id).eq('client_id',doc.client_id).single():null,
 ]);
 if(lines.error||payments.error||client.error||!client.data||property?.error)return null;
 const a=property?.data;
 const address=a?[a.address_line1,a.city,[a.state,a.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', '):'';
 return presentCustomerDocument(doc as DocumentInput,lines.data||[],(payments.data||[]).reduce((n,p)=>n+Number(p.amount),0),client.data.name,address);
}
export default async function CustomerDocumentPage({searchParams}:{searchParams:Promise<Query>}){
 const query=await searchParams;
 const demo=one(query.demo);
 if(demo==='estimate'&&!query.id&&!query.share&&query.packet)return <DemoPacketViewer packetId={one(query.packet)}/>;
 if((demo==='estimate'||demo==='invoice')&&!query.id&&!query.share&&!query.packet)return <CustomerDocumentView document={exampleCustomerDocument(demo,one(query.footage)==='1')} demo special={demo==='estimate'&&one(query.special)==='1'?staticSpecialOrder:undefined}/>;
 let document:CustomerDocument|null=null;
 try{document=await getIssued(one(query.id),one(query.share))}catch{/* Invalid or unavailable links use the same safe response. */}
 return <CustomerDocumentView document={document} demo={false}/>;
}
