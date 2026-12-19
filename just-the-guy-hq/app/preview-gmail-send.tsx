'use client';
import {useEffect,useRef,useState} from 'react';
import {Mail,Send} from 'lucide-react';
import {isGoogleClientId,previewSender,previewScopes,verifyPreviewSender,preparePreviewMime,deliverPreviewMime,GmailPreviewError} from '../lib/preview-gmail';
import {invoicePaymentPreferenceKey,noOnlineInvoicePayment,readInvoicePaymentOption,type InvoicePaymentOption} from '../lib/invoice-payment-option';
import {validBillingEmail} from '../lib/billing-delivery';
import type {BillingPdfData} from '../lib/billing-pdf-render';
import {demoPropertyPhotos,validateInvoicePhotoSelection,propertyPhotoSignature} from '../lib/property-photos';
import type {BillingAttachment} from '../lib/billing-mime';
type TokenResponse={access_token?:string;expires_in?:number|string;scope?:string;error?:string};
type GIS={accounts:{oauth2:{initTokenClient:(options:{client_id:string;scope:string;hint:string;callback:(r:TokenResponse)=>void;error_callback:()=>void})=>{requestAccessToken:(options:{prompt:string})=>void}}}};
const gis=()=> (window as Window&{google?:GIS}).google?.accounts?.oauth2;
const key='jtg-preview-gmail-public-client-id';
export default function PreviewGmailSend({data,recipient,disabled,photoIds=[],propertyId,estimateId,invoiceDraftKey}:{data:BillingPdfData;recipient:string;disabled?:boolean;photoIds?:string[];propertyId?:string|null;estimateId?:string;invoiceDraftKey?:string}){
 const [open,setOpen]=useState(false),[clientId,setClientId]=useState(process.env.NEXT_PUBLIC_HQ_TEST_GMAIL_CLIENT_ID||''),[ready,setReady]=useState(false),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const paymentKey=invoicePaymentPreferenceKey(estimateId||invoiceDraftKey||'unsaved');
 const [payment,setPayment]=useState<InvoicePaymentOption>(noOnlineInvoicePayment);
 useEffect(()=>{if(data.doc.kind==='invoice'){try{setPayment(readInvoicePaymentOption(localStorage.getItem(paymentKey)));}catch{setPayment(noOnlineInvoicePayment);}}},[data.doc.kind,paymentKey]);
 function changePayment(value:InvoicePaymentOption){setPayment(value);try{localStorage.setItem(paymentKey,JSON.stringify(value));}catch{}}
 const token=useRef<{value:string;expires:number}|null>(null),locked=useRef(false),generation=useRef(0);
 useEffect(()=>{try{setClientId(process.env.NEXT_PUBLIC_HQ_TEST_GMAIL_CLIENT_ID||localStorage.getItem(key)||'');}catch{}return()=>{generation.current++;token.current=null;}},[]);
 useEffect(()=>{
  if(!open||!isGoogleClientId(clientId))return;
  if(gis()){setReady(true);return;}
  let script=document.querySelector<HTMLScriptElement>('script[data-hq-gis]');
  if(!script){script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.dataset.hqGis='true';document.head.appendChild(script);}
  const loaded=()=>setReady(Boolean(gis()));const failed=()=>setError('Google sign-in could not load. Check your connection and refresh.');
  script.addEventListener('load',loaded);script.addEventListener('error',failed);
  return()=>{script?.removeEventListener('load',loaded);script?.removeEventListener('error',failed);};
 },[open,clientId]);
 function changeId(value:string){generation.current++;token.current=null;setConnected(false);setClientId(value);setError('');setMessage('');try{if(isGoogleClientId(value))localStorage.setItem(key,value.trim());else localStorage.removeItem(key);}catch{}}
 function connect(){
  if(!ready||!gis()||!isGoogleClientId(clientId)||locked.current)return;
  locked.current=true;setBusy(true);setError('');setMessage('');token.current=null;setConnected(false);
  const instance=++generation.current;
  const failed=()=>{if(instance!==generation.current)return;locked.current=false;setBusy(false);setError('Gmail connection was cancelled or blocked. Try again.');};
  try{gis()!.initTokenClient({client_id:clientId.trim(),scope:previewScopes,hint:previewSender,error_callback:failed,callback:async r=>{
   if(instance!==generation.current)return;
   try{
    if(r.error||!r.access_token||!r.scope?.split(/\s+/).includes('https://www.googleapis.com/auth/gmail.send'))throw Error('Approve Gmail sending permission to continue.');
    await verifyPreviewSender(r.access_token);
    if(instance!==generation.current)return;
    token.current={value:r.access_token,expires:Date.now()+Math.max(0,Number(r.expires_in||0)-30)*1000};setConnected(true);setMessage('Business Gmail connected for this session.');
   }catch(e){if(instance===generation.current)setError(e instanceof Error?e.message:'Cannot connect Gmail.');}
   finally{if(instance===generation.current){locked.current=false;setBusy(false);}}
  }}).requestAccessToken({prompt:'select_account consent'});}catch{failed();}
 }
 async function send(){
  if(locked.current||disabled)return;
  const address=recipient.trim();
  if(!validBillingEmail(address)){setError('Enter a valid recipient email above.');return;}
  const auth=token.current;
  if(!auth||auth.expires<=Date.now()){setConnected(false);token.current=null;setError('Reconnect business Gmail before sending.');return;}
  if(!window.confirm('Send a REAL, clearly marked test '+data.doc.kind+' email to '+address+(photoIds.length?' with '+photoIds.length+' selected photo(s)':'')+'? Use your own or an authorized test recipient. No real payment or legal signature is requested.'))return;
  locked.current=true;setBusy(true);setError('');setMessage('');
  try{
   const photos:BillingAttachment[]=[];
   if(photoIds.length){
    if(data.doc.kind!=='invoice'||!propertyId)throw Error('Select a saved property to attach test photos.');
    const rows=await demoPropertyPhotos('demo',propertyId);
    const invalid=validateInvoicePhotoSelection(rows,photoIds);if(invalid)throw Error(invalid);
    for(const id of photoIds){const row=rows.find(r=>r.id===id);if(!row?.blob||row.state!=='ready')throw Error('A selected photo is not available.');const bytes=new Uint8Array(await row.blob.arrayBuffer());if(!propertyPhotoSignature(bytes.subarray(0,12),row.mime_type))throw Error('A selected photo has an invalid format.');photos.push({filename:row.name,mimeType:row.mime_type,bytes});}
   }
   const raw=await preparePreviewMime(data,address,photos,data.doc.kind==='estimate'?{origin:window.location.origin,storage:localStorage,estimateId:estimateId||crypto.randomUUID()}:undefined,data.doc.kind==='invoice'?{option:payment,origin:window.location.origin}:undefined);
   await verifyPreviewSender(auth.value);
   await deliverPreviewMime(auth.value,raw);
   setMessage('Real test email sent by Gmail to '+address+'. Check the recipient’s inbox. Your draft is unchanged.');
  }catch(e){if(e instanceof GmailPreviewError&&e.reconnect){token.current=null;setConnected(false);}setError(e instanceof Error?e.message:'Could not send test email.');}finally{locked.current=false;setBusy(false);}
 }
 return <section className="billingContractPreview" aria-label="Real test email"><button type="button" className="billingSendPrimary" onClick={()=>setOpen(v=>!v)} aria-expanded={open} disabled={busy}><Mail size={19}/> {open?'Close real test email':'Send a real test email'}</button>{open&&<div style={{display:'grid',gap:10,marginTop:12}}><strong>Real email preview</strong><p>Send the current {data.doc.kind}{data.doc.kind==='estimate'?' and sample agreement':''} as marked test PDFs to the email above.{data.doc.kind==='estimate'?' The email includes a test signing link for this estimate. Open it in the same browser profile you send from.':''} This does not issue an invoice, request payment or create a legal signature.</p>{data.doc.kind==='invoice'&&<fieldset className="billingContractPreview" style={{margin:0,minWidth:0}}><legend>Invoice payment</legend><label style={{display:'flex',gap:8,alignItems:'center'}}><input type="checkbox" checked={payment.enabled} disabled={busy} onChange={e=>changePayment({enabled:e.target.checked,sandboxLink:e.target.checked?payment.sandboxLink:''})}/> Allow online payment with Square</label>{payment.enabled?<><label style={{display:'grid',gap:6,marginTop:8}}>Square Sandbox payment link (optional)<input type="url" value={payment.sandboxLink} onChange={e=>changePayment({...payment,sandboxLink:e.target.value})} placeholder="https://sandbox.square.link/u/…" disabled={busy} style={{width:'100%',padding:9,border:'1px solid #bdcddd',borderRadius:7}}/></label><p>Leave blank to see a no-charge sample button. Only Square Sandbox links are accepted here; nothing can charge a real card.</p></>:<p>Billing notice and invoice PDF only. No payment button or signature request.</p>}</fieldset>}<label style={{display:'grid',gap:6,fontWeight:600}}>Google web OAuth client ID (public)<input style={{width:'100%',boxSizing:'border-box',padding:'11px 12px',border:'1px solid #bdcddd',borderRadius:8,fontSize:14}} value={clientId} disabled={busy} onChange={e=>changeId(e.target.value)} placeholder="…apps.googleusercontent.com" autoComplete="off" /></label>{!isGoogleClientId(clientId)&&<p className="muted">One-time setup: enable Gmail API and create a web OAuth client in <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">Google Cloud Console</a>. Register this preview's exact site origin and add the business Gmail as a test user. Paste only the public client ID, never a secret or password.</p>}{!connected&&<button type="button" className="primary" onClick={connect} disabled={!ready||!isGoogleClientId(clientId)||busy}>{busy?'Connecting…':error?'Reconnect business Gmail':'Authorize business Gmail'}</button>}{connected&&<button type="button" className="outline" onClick={connect} disabled={busy}>Reconnect business Gmail</button>}{connected&&<button type="button" className="billingSendPrimary" onClick={()=>void send()} disabled={busy||disabled}><Send size={18}/> {busy?'Sending…':'Send real test email'}</button>}{error&&<p className="error" role="alert">{error}</p>}{message&&<p className="success" role="status">{message}</p>}<small>Authorization stays in this browser session; no password or access token is saved.</small></div>}</section>;
}
