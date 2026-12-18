import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {renderBillingEmail} from '../../lib/billing-email-template';
import {exampleCustomerDocument,formatDocumentDate} from '../../lib/customer-document';
export const metadata={title:'Sample customer email | Just The Guy HQ',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function EmailPreview({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const p=await searchParams;const kind=p.demo==='invoice'?'invoice':'estimate';
 const brand=await readFile(path.join(process.cwd(),'public','jtg-email-logo.png'));
 const doc=exampleCustomerDocument(kind);
 const template=renderBillingEmail({kind,number:doc.number,title:doc.title,customer:doc.billTo,total:doc.total,paid:doc.paid,deadline:formatDocumentDate(doc.deadline),address:doc.address,hasLogo:true,viewUrl:'https://example.invalid/customer-document?demo='+kind});
 // Only this fixed synthetic preview substitutes the relative, same-site demo URL.
 const html=template.html.replace('cid:jtg-brand-logo','data:image/png;base64,'+brand.toString('base64')).replace('https://example.invalid/customer-document?demo='+kind,'/customer-document?demo='+kind).replace('<a href="/customer-document?demo='+kind+'"','<a target="_top" href="/customer-document?demo='+kind+'"');
 return <main style={{background:'#eef1f5',minHeight:'100vh',padding:'0',margin:'0'}}><div style={{maxWidth:640,margin:'0 auto',padding:'13px 16px',display:'flex',alignItems:'center',gap:12,justifyContent:'space-between',flexWrap:'wrap'}}><span style={{fontSize:12,fontWeight:700,color:'#334155'}}>EMAIL DESIGN PREVIEW · SAMPLE DATA</span><span><a href="/email-preview?demo=estimate" style={{fontSize:13,marginRight:12}}>Estimate</a><a href="/email-preview?demo=invoice" style={{fontSize:13}}>Invoice</a></span></div><iframe title="Example customer email" srcDoc={html} sandbox="allow-same-origin allow-top-navigation-by-user-activation" style={{display:'block',border:0,width:'100%',height:'1150px'}}/></main>;
}
