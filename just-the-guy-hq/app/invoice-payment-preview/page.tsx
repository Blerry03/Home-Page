import type {Metadata} from 'next';
export const metadata:Metadata={title:'Square payment button preview | Just The Guy HQ',robots:{index:false,follow:false}};
export default function PaymentPreview(){
 return <main style={{maxWidth:600,margin:'50px auto',padding:24,fontFamily:'system-ui',color:'#18344f'}}>
  <img width={148} src="/jtg-email-logo.png" alt="Just The Guy Gutters &amp; Exteriors"/>
  <p><strong>TEST ONLY</strong></p><h1>Square payment button preview</h1>
  <p>On a live invoice with online payments enabled, this button will take the customer to Square’s checkout. This preview does not open a live checkout, take payment, or request a signature.</p>
 </main>;
}
