export type InvoicePaymentOption={enabled:boolean;sandboxLink:string};
export const noOnlineInvoicePayment:InvoicePaymentOption={enabled:false,sandboxLink:''};
export const invoicePaymentPreferenceKey=(invoiceKey:string)=>'jtg-hq-preview-invoice-payment-v1:'+invoiceKey;
export function readInvoicePaymentOption(raw:string|null):InvoicePaymentOption{
 try{const item=JSON.parse(raw||'null');if(item&&item.enabled===true)return {enabled:true,sandboxLink:typeof item.sandboxLink==='string'?item.sandboxLink:''};}catch{}
 return noOnlineInvoicePayment;
}
export function squareSandboxCheckout(value:string):string|null{
 try{const url=new URL(value.trim());return url.protocol==='https:'&&url.host==='sandbox.square.link'&&!url.username&&!url.password&&/^\/u\/[a-zA-Z0-9_-]{1,150}\/?$/.test(url.pathname)&&!url.search&&!url.hash?url.toString():null;}catch{return null;}
}
export function previewInvoicePaymentLink(kind:'estimate'|'invoice',balance:number,option:InvoicePaymentOption,origin:string):string|undefined{
 if(kind!=='invoice'||!option.enabled||!(balance>0))return;
 if(option.sandboxLink.trim()){
  const link=squareSandboxCheckout(option.sandboxLink);if(!link)throw Error('Use a Square Sandbox link (https://sandbox.square.link/u/…) for this test, or leave the link blank for a no-charge preview.');
  return link;
 }
 const url=new URL('/invoice-payment-preview',origin);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('The payment button preview needs a secure HTTPS HQ preview.');
 return url.toString();
}
