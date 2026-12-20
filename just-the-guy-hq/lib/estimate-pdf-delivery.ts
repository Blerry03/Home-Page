export const estimatePdfDeliveryMode='estimate-pdf-only';
export const estimatePdfNotice='This estimate is provided for review only. It does not request a signature or payment and does not authorize work. Any work agreement is separate.';
export function canEmailEstimatePdf(previewGmailReady:boolean,mode:unknown){
 return previewGmailReady&&mode===estimatePdfDeliveryMode;
}
export function estimatePdfDocument<T extends {contract_terms?:string|null}>(doc:T){
 // An estimate PDF send must never transmit saved agreement language or a signing draft.
 return {...doc,contract_terms:estimatePdfNotice};
}
