'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Mail,RefreshCw,Reply,Send} from 'lucide-react';
import type {Client} from '../lib/data';
import {isGoogleClientId,verifyPreviewSender} from '../lib/preview-gmail';
import {businessGmail,buildCustomerMail,customerGmailScopes,gmailRead,gmailSend,readCustomerGmail,sendCustomerGmail,type CustomerGmailMessage as Message} from '../lib/customer-gmail';
import styles from './customer-messaging.module.css';

type TokenResult={access_token?:string;scope?:string;expires_in?:string|number;error?:string};
type Google={accounts:{oauth2:{initTokenClient:(config:{client_id:string;scope:string;hint:string;include_granted_scopes:boolean;callback:(r:TokenResult)=>void;error_callback:()=>void})=>{requestAccessToken:(options:{prompt:string})=>void}}}};
const google=()=> (window as Window&{google?:Google}).google?.accounts?.oauth2;
export function useBusinessGmail(enabled:boolean,workspaceKey:string){
 const [id,setId]=useState(''),[ready,setReady]=useState(false),[connected,setConnected]=useState(false),[connecting,setConnecting]=useState(false),[error,setError]=useState('');
 const auth=useRef<{value:string;expires:number}|null>(null),generation=useRef(0),lock=useRef(false);
 const clear=useCallback(()=>{++generation.current;auth.current=null;lock.current=false;setConnected(false);setConnecting(false)},[]);
 useEffect(()=>{
  clear();
  if(!enabled)return;
  try{setId(process.env.NEXT_PUBLIC_HQ_TEST_GMAIL_CLIENT_ID||localStorage.getItem('jtg-preview-gmail-public-client-id')||'')}catch{}
  let script=document.querySelector<HTMLScriptElement>('script[data-hq-gis]');
  if(!google()&&!script){script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.dataset.hqGis='true';document.head.appendChild(script);}
  const loaded=()=>setReady(Boolean(google())),failed=()=>setError('Google sign-in did not load. Refresh and try again.');
  loaded();script?.addEventListener('load',loaded);script?.addEventListener('error',failed);
  return()=>{++generation.current;auth.current=null;script?.removeEventListener('load',loaded);script?.removeEventListener('error',failed);};
 },[enabled,workspaceKey,clear]);
 function connect(){
  const gis=google();if(!enabled||!gis||!isGoogleClientId(id)||lock.current)return;
  clear();lock.current=true;const version=generation.current;setConnecting(true);setError('');
  const failed=()=>{if(version===generation.current){lock.current=false;setConnecting(false);setError('Google sign-in was cancelled or blocked. Try again.');}};
  try{gis.initTokenClient({client_id:id.trim(),scope:customerGmailScopes,hint:businessGmail,include_granted_scopes:false,error_callback:failed,callback:async r=>{
   if(version!==generation.current)return;
   try{
    const scopes=new Set((r.scope||'').split(/\s+/));
    if(r.error||!r.access_token||!scopes.has(gmailRead)||!scopes.has(gmailSend))throw Error('Approve both Gmail reading and sending permissions to connect.');
    await verifyPreviewSender(r.access_token);
    if(version!==generation.current)return;
    const expires=Date.now()+(Number(r.expires_in)-30)*1000;
    if(!(expires>Date.now()))throw Error('Google did not provide a valid session. Reconnect Gmail.');
    auth.current={value:r.access_token,expires};setConnected(true);
   }catch(e){if(version===generation.current)setError(e instanceof Error?e.message:'Unable to connect Gmail.');}
   finally{if(version===generation.current){lock.current=false;setConnecting(false);}}
  }}).requestAccessToken({prompt:'select_account consent'});}catch{failed();}
 }
 const token=useCallback(()=>{
  if(auth.current&&auth.current.expires>Date.now())return auth.current.value;
  clear();throw Error('Your Gmail session ended. Reconnect to continue.');
 },[clear]);
 return {enabled,id,ready,connected,connecting,error,setId:(v:string)=>{clear();setId(v);},connect,clear,token};
}

export default function CustomerGmail({customer,demo,emails,gmail,onOpenCustomer}:{customer:Client;demo:boolean;emails:string[];gmail:ReturnType<typeof useBusinessGmail>;onOpenCustomer?:()=>void}){
 const [chosen,setChosen]=useState('');
 const recipient=emails.includes(chosen)?chosen:emails[0]||'';
 return <div className={styles.conversation} aria-label={'Customer email with '+customer.name}>
  <header className={styles.chatHead}><div className={styles.avatar}><Mail size={19}/></div><div className={styles.chatTitle}><h3>{customer.name}</h3><span>{recipient||'No unique customer email on file'}</span></div>{onOpenCustomer&&<button type="button" className={styles.openCustomer} onClick={onOpenCustomer}>Customer record</button>}</header>
  {emails.length>1&&<div className={styles.composer}><label className={styles.composerLabel}>Customer contact<select value={recipient} onChange={e=>setChosen(e.target.value)}>{emails.map(e=><option key={e}>{e}</option>)}</select></label></div>}
  {!recipient?<div className={styles.composer}><p className={styles.helper}>Add an email to this customer’s contact record. Addresses shared by multiple customers aren’t shown here.</p></div>:demo||gmail.connected?<MailThread key={recipient} recipient={recipient} gmail={gmail} demo={demo}/>:<div className={styles.composer}>
   {!gmail.enabled?<p className={styles.helper}>This workspace hasn’t been enabled for customer email. For now, use the business Gmail inbox.</p>:<>
    <p className={styles.helper}>Google’s read permission covers the mailbox. HQ only displays one-to-one emails for the selected contact and doesn’t store mailbox content or tokens.</p>
    <label className={styles.composerLabel}>Google OAuth web client ID<input value={gmail.id} disabled={gmail.connecting} onChange={e=>gmail.setId(e.target.value)}/></label>
    <button type="button" className={styles.send} disabled={!gmail.ready||!isGoogleClientId(gmail.id)||gmail.connecting} onClick={gmail.connect}><Mail size={16}/> {gmail.connecting?'Connecting…':'Connect business Gmail'}</button>
    {gmail.error&&<p role="alert" className={styles.error}>{gmail.error}</p>}
   </>}
  </div>}
 </div>;
}
function MailThread({recipient,gmail,demo}:{recipient:string;gmail:ReturnType<typeof useBusinessGmail>;demo:boolean}){
 const [subject,setSubject]=useState(''),[body,setBody]=useState(''),[reply,setReply]=useState<Message|null>(null);
 const [messages,setMessages]=useState<Message[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[confirming,setConfirming]=useState(false);
 const alive=useRef(true),lock=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 async function load(){
  if(demo||lock.current)return;
  lock.current=true;setBusy(true);setError('');
  try{const rows=await readCustomerGmail(gmail.token(),recipient);if(alive.current)setMessages(rows);}
  catch(e){if(alive.current)setError(e instanceof Error?e.message:'Could not load emails.');}
  finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 async function send(){
  if(lock.current||!confirming)return;
  lock.current=true;setBusy(true);setError('');setNotice('');setConfirming(false);
  let accepted=false;
  try{
   const payload=buildCustomerMail(recipient,subject,body,reply||undefined);
   if(demo){
    const id=crypto.randomUUID();
    setMessages(old=>[...old||[],{id,threadId:reply?.threadId||id,messageId:'<'+id+'@example.com>',subject:reply?.subject||subject.trim(),body:body.trim(),incoming:false,unread:false,timestamp:Date.now()}]);
   }else{
    const auth=gmail.token();
    await verifyPreviewSender(auth);
    if(!alive.current)return;
    await sendCustomerGmail(auth,payload);
   }
   accepted=true;
   if(alive.current){setNotice(demo?'Sample added. No email was sent.':'Gmail accepted the email.');setBody('');setSubject('');setReply(null);}
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'Could not send email.');}
  finally{lock.current=false;if(alive.current)setBusy(false)}
  if(accepted&&!demo&&alive.current)void load();
 }
 function seed(){
  const id=crypto.randomUUID();
  setMessages(old=>[...old||[],{id,threadId:id,messageId:'<'+id+'@example.com>',subject:'Gutter project question',body:'Hi! Are the new downspouts included in the estimate?',incoming:true,unread:true,timestamp:Date.now()}]);
 }
 return <>
  <div className={styles.composer}><div className={styles.composeActions}>
   <button type="button" className={styles.simulate} disabled={busy||confirming} onClick={demo?seed:()=>void load()}><RefreshCw size={14}/> {demo?'Add sample customer reply':messages?'Refresh customer emails':'Load customer emails'}</button>
   {demo?<small>Preview only</small>:<button type="button" className={styles.simulate} disabled={busy} onClick={gmail.clear}>Disconnect</button>}
  </div></div>
  <div className={styles.history} aria-label="Customer email history">
   {!messages?.length&&<div className={styles.emptyHistory}><Mail size={31}/><strong>{messages?'No recent one-to-one emails found':'No emails loaded'}</strong><p>{demo?'Try the sample customer reply above.':'Load recent email or write a new email below.'}</p></div>}
   {messages?.map(m=><article key={m.id} className={styles.message} data-incoming={m.incoming}><div className={styles.messageMeta}><strong>{m.incoming?'Customer email':'Sent email'}{m.unread?' · Unread in Gmail':''}</strong>{m.timestamp>0&&<time>{new Date(m.timestamp).toLocaleString()}</time>}</div><strong className={styles.emailSubject}>{m.subject}</strong><p>{m.body}</p>{m.messageId&&<button type="button" className={styles.simulate} disabled={busy||confirming} onClick={()=>{setReply(m);setNotice('');}}><Reply size={14}/> Reply</button>}</article>)}
  </div>
  <div className={styles.composer} aria-label="Compose customer email">
   {error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status" className={styles.helper}>{notice}</p>}
   <p className={styles.helper}>From: {businessGmail}<br/>To: {recipient}</p>
   {reply?<div className={styles.composeActions}><strong className={styles.emailSubject}>Replying to: {reply.subject}</strong><button type="button" className={styles.simulate} disabled={busy||confirming} onClick={()=>setReply(null)}>New subject instead</button></div>:<label className={styles.composerLabel}>Subject<input value={subject} maxLength={160} disabled={busy||confirming} onChange={e=>setSubject(e.target.value)}/></label>}
   <label className={styles.composerLabel}>Email message<textarea value={body} maxLength={4000} rows={3} disabled={busy||confirming} onChange={e=>setBody(e.target.value)}/></label>
   {confirming?<div className={styles.emailConfirm}><strong>{demo?'Add this sample email?':'Send this email to '+recipient+'?'}</strong><div className={styles.composeActions}><button className={styles.simulate} type="button" onClick={()=>setConfirming(false)}>Keep editing</button><button className={styles.send} type="button" onClick={()=>void send()}><Send size={15}/> {demo?'Add sample':'Confirm send'}</button></div></div>:<button type="button" className={styles.send} disabled={busy||!body.trim()||(!reply&&!subject.trim())} onClick={()=>setConfirming(true)}><Send size={15}/> {demo?'Review sample email':'Review email'}</button>}
  </div>
 </>;
}
