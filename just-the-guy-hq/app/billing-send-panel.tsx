'use client';
import {Mail,Send,ShieldCheck,ArrowRight} from 'lucide-react';
export default function BillingSendPanel({kind,recipient,simulation,disabled,busy,onSend,photoCount=0,feedback,error,signingLink}:{kind:'estimate'|'invoice';recipient:string;simulation:boolean;disabled?:boolean;busy:boolean;onSend:()=>void;photoCount?:number;feedback?:string;error?:string;signingLink?:string}){
 const label=kind==='estimate'?'Estimate':'Invoice';
 return <section className="billingSendPanel" aria-label={label+' delivery'}>
  <div className="billingSendHeading"><span className="billingSendIcon"><Mail size={22}/></span><div><span className="billingSendEyebrow">FINAL STEP</span><h3>Send {label.toLowerCase()}</h3><p>{recipient?<><strong>To:</strong> {recipient}</>:'Enter the recipient email above.'}</p></div></div>
  <p className="billingSendContext">{kind==='estimate'?<><ShieldCheck size={17}/> Includes estimate scope acceptance and the separate built-in service contract.</>:<><ShieldCheck size={17}/> Branded invoice PDF{photoCount>0?' plus '+photoCount+' selected job photo'+(photoCount===1?'':'s'):''}.</>}</p>
  {error&&<p className="billingSendError">{error}</p>}{feedback&&<p className="billingSendFeedback" role="status">{feedback}</p>}
  {signingLink&&<a className="billingSigningLink" href={signingLink} target="_blank" rel="noreferrer">Preview customer signing experience <ArrowRight size={16}/></a>}
  <button type="button" className="billingSendPrimary" disabled={disabled||busy} onClick={onSend}><Send size={21}/><span>{busy?'Working…':simulation?'Simulate Send '+label:'Send '+label}</span><ArrowRight size={19}/></button>
  <small className="billingSendSafety">{simulation?'Preview mode — sending is simulated; absolutely no email is sent.':kind==='estimate'?'Live signing is not enabled yet. Your estimate stays saved as a draft.':'Sends only after you confirm the recipient. No automatic reminders.'}</small>
 </section>;
}
