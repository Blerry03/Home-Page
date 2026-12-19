'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import {ArrowLeft,MessageCircle,Search,Send,StickyNote,LockKeyhole,RefreshCw,Phone,Mail,Archive,UserPlus,X,PenLine,Star} from 'lucide-react';
import {usSmsPhone,manualSmsBody} from '../lib/customer-sms';
import {type Client,type Contact} from '../lib/data';
import {type CustomerMessage,type MessageComposeMode,MAX_MESSAGE_LENGTH,composeMessageKind,createDemoMessage,demoMessageStorageKey,filterMessageClients,messageBodyError,messageKindLabel,readDemoMessages,visibleCustomerMessages,conversationRows,conversationPrefsKey,readConversationPrefs,emptyConversationPrefs,type ConversationPrefs} from '../lib/customer-messaging';
import styles from './customer-messaging.module.css';
import CustomerGmail, {useBusinessGmail} from './customer-gmail-panel';
import {customerEmail} from '../lib/customer-gmail';
const db=process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY):null;
const fields='id,organization_id,client_id,kind,body,actor_id,created_at';
const dateLabel=(value:string)=>new Date(value).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
export default function CustomerMessaging({organizationId,clients,contacts,initialClientId,viewerUserId,onOpenCustomer,onCreateCustomer}:{organizationId:string;clients:Client[];contacts:Contact[];initialClientId?:string;viewerUserId?:string|null;onOpenCustomer?:(id:string)=>void;onCreateCustomer?:()=>void}){
 const demo=organizationId==='demo';
 const gmailEnabled=!demo&&Boolean(viewerUserId)&&process.env.NEXT_PUBLIC_HQ_GMAIL_MESSAGES_ENABLED==='true';
 const gmail=useBusinessGmail(gmailEnabled,organizationId+'/'+(viewerUserId||''));
 const [channel,setChannel]=useState<'email'|'notes'>('email');
 const [sms,setSms]=useState<{enabled:boolean;testOnly?:boolean}>({enabled:false});
 useEffect(()=>{if(demo||!db||process.env.NEXT_PUBLIC_HQ_CUSTOMER_SMS_UI!=='true')return;let active=true;void (async()=>{
  try{const {data:{session}}=await db.auth.getSession();if(!session)return;
   const res=await fetch('/api/messages/send',{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'}),data=await res.json();
   if(active&&data.enabled===true&&data.organizationId===organizationId)setSms({enabled:true,testOnly:data.testOnly===true});
  }catch{}
 })();return()=>{active=false};},[demo,organizationId,viewerUserId]);

 const [search,setSearch]=useState(''),[selected,setSelected]=useState(initialClientId||''),[mobileThread,setMobileThread]=useState(Boolean(initialClientId)),[demoRows,setDemoRows]=useState<CustomerMessage[]>([]);
 const [composing,setComposing]=useState(false),[recipientSearch,setRecipientSearch]=useState(''),[focusRequest,setFocusRequest]=useState(0);
 const prefKey=conversationPrefsKey(organizationId,viewerUserId);
 const [prefs,setPrefs]=useState<ConversationPrefs>(emptyConversationPrefs);
 useEffect(()=>{const sync=()=>{try{setPrefs(readConversationPrefs(localStorage.getItem(prefKey)))}catch{setPrefs(emptyConversationPrefs)}};const onStorage=(e:StorageEvent)=>{if(!e.key||e.key===prefKey)sync()};sync();window.addEventListener('storage',onStorage);return()=>window.removeEventListener('storage',onStorage)},[prefKey]);
 function updatePrefs(fn:(old:ConversationPrefs)=>ConversationPrefs){
  try{const next=fn(readConversationPrefs(localStorage.getItem(prefKey)));localStorage.setItem(prefKey,JSON.stringify(next));setPrefs(next);}
  catch{setPrefs(fn);}
 }
 const eligible=useMemo(()=>filterMessageClients(clients,organizationId,''),[clients,organizationId]);
 useEffect(()=>{if(initialClientId&&eligible.some(c=>c.id===initialClientId)){setSelected(initialClientId);setMobileThread(true)}},[initialClientId,eligible]);
 useEffect(()=>{if(selected&&!eligible.some(c=>c.id===selected))setSelected('')},[eligible,selected]);
 useEffect(()=>{if(!demo)return;const update=()=>setDemoRows(readDemoMessages(localStorage.getItem(demoMessageStorageKey)));update();window.addEventListener('storage',update);return()=>window.removeEventListener('storage',update)},[demo]);
 const visible=conversationRows(filterMessageClients(clients,organizationId,search),demoRows,organizationId,prefs),active=eligible.find(c=>c.id===selected);
 useEffect(()=>{if(!selected||!mobileThread)return;const rows=visibleCustomerMessages(demoRows,organizationId,selected);const inbound=rows.findLast(m=>m.kind==='inbound'||m.kind==='demo_inbound');if(!inbound)return;updatePrefs(old=>{if(old.seen.some(([id,message])=>id===selected&&message===inbound.id))return old;return {...old,seen:[...old.seen.filter(([id])=>id!==selected),[selected,inbound.id]]}});},[selected,mobileThread,demoRows,organizationId,prefKey]);
 const openConversation=(id:string,focus=false)=>{setSelected(id);setMobileThread(true);setComposing(false);setRecipientSearch('');if(focus){setSearch('');setFocusRequest(n=>n+1)}};
 const recipients=filterMessageClients(clients,organizationId,recipientSearch);
 const latest=(id:string)=>visibleCustomerMessages(demoRows,organizationId,id).at(-1);
 const appendDemo=(row:CustomerMessage)=>{const next=[...readDemoMessages(localStorage.getItem(demoMessageStorageKey)),row];localStorage.setItem(demoMessageStorageKey,JSON.stringify(next));setDemoRows(next)};
 return <section className={styles.root} aria-label="Customer messaging">
  <div className={styles.title}><div><span className={styles.eyebrow}>TEAM COMMUNICATIONS</span><h2>Messages</h2><p>Customer email and private team notes, organized by customer.</p></div><span className={styles.privacy}><LockKeyhole size={15}/> Internal workspace</span></div>
  <div className={styles.notice}>{demo?<><strong>PREVIEW · no emails are sent.</strong> Use fictional details. Changes in this preview stay in this browser.</>:<><strong>Business Gmail · customer email only.</strong> {gmailEnabled?'Open a customer to load one-to-one emails. Team notes never go to customers.':'Gmail is not connected to this workspace yet. Internal notes and unsent drafts are separate.'}</>}</div>
  <div className={styles.shell} data-mobile-thread={mobileThread}>
   <aside className={styles.threads} aria-label="Customer conversations"><div className={styles.listHead}><strong>Conversations <span>{eligible.length}</span></strong><button type="button" className={styles.newConversation} onClick={()=>{setMobileThread(false);setComposing(true);setRecipientSearch('')}}><PenLine size={17}/> New conversation</button>{!composing&&<label className={styles.search}><Search size={17}/><input aria-label="Search customer conversations" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name or phone"/></label>}</div>
   {composing?<div className={styles.recipientPicker} aria-label="New conversation"><div className={styles.recipientHeading}><div><strong>Start a conversation</strong><p>Choose a customer to message. Existing history stays together.</p></div><button type="button" aria-label="Cancel new conversation" onClick={()=>{setComposing(false);setRecipientSearch('')}}><X size={19}/></button></div><label className={styles.search}><Search size={17}/><input autoFocus aria-label="Search recipients" value={recipientSearch} onChange={e=>setRecipientSearch(e.target.value)} placeholder="Type a name or phone number"/></label><div className={styles.recipients}>{recipients.length?recipients.map(c=><button type="button" key={c.id} className={styles.recipient} onClick={()=>openConversation(c.id,true)}><span className={styles.avatar}>{c.name.trim().slice(0,2).toUpperCase()||'JT'}</span><span className={styles.threadText}><strong>{c.name}</strong><small>{c.phone||'No phone on file'}{demo&&latest(c.id)?' · Existing conversation':''}</small></span><MessageCircle size={16}/></button>):<p className={styles.emptyList}>No matching customers.</p>}</div>{onCreateCustomer&&<button type="button" className={styles.addRecipient} onClick={onCreateCustomer}><UserPlus size={16}/> Add a new customer</button>}</div>:<div className={styles.threadList}>{visible.length?visible.map(({client:c,last,starred,unread})=>{return <div key={c.id} className={styles.threadRow} data-unread={unread}><button type="button" className={styles.thread} aria-label={c.name+(unread?' (unread)':'')} aria-pressed={c.id===selected} onClick={()=>openConversation(c.id)}><span className={styles.avatar}>{c.name.trim().slice(0,2).toUpperCase()||'JT'}</span><span className={styles.threadText}><strong>{c.name}</strong><small>{last?(last.kind==='internal_note'?'Internal note: ':last.kind==='demo_outbound'?'Test reply: ':'')+last.body:c.phone||'Open conversation'}</small></span>{last&&<small className={styles.threadDate}>{dateLabel(last.created_at)}</small>}</button><button type="button" className={styles.star} aria-pressed={starred} aria-label={(starred?'Unstar ':'Star ')+c.name} onClick={()=>updatePrefs(old=>({...old,stars:old.stars.includes(c.id)?old.stars.filter(id=>id!==c.id):[...old.stars,c.id]}))}><Star size={18} fill={starred?'currentColor':'none'}/></button></div>}):<p className={styles.emptyList}>{eligible.length?'No matching conversations.':'Add a customer first to start a conversation.'}</p>}</div>}</aside>
   {active?<div className={styles.conversation}>
    <div className={styles.channelTabs}>
     <button type="button" className={styles.mobileBack} onClick={()=>setMobileThread(false)} aria-label="Back to customer list"><ArrowLeft size={17}/></button>
     <button type="button" aria-pressed={channel==='email'} onClick={()=>setChannel('email')}><Mail size={16}/> Customer email</button>
     <button type="button" aria-pressed={channel==='notes'} onClick={()=>setChannel('notes')}><StickyNote size={16}/> Team notes</button>
    </div>
    {channel==='email'?<CustomerGmail key={organizationId+'/'+active.id} customer={active} demo={demo} gmail={gmail} emails={[...new Set(contacts.filter(c=>c.client_id===active.id&&c.organization_id===organizationId).map(c=>customerEmail(c.email)).filter(Boolean))].filter(email=>!contacts.some(c=>c.organization_id===organizationId&&c.client_id!==active.id&&customerEmail(c.email)===email))} onOpenCustomer={onOpenCustomer?()=>onOpenCustomer(active.id):undefined}/>:<Conversation key={organizationId+'/'+active.id} organizationId={organizationId} customer={active} smsEnabled={sms.enabled} viewerUserId={viewerUserId} focusRequest={focusRequest} demoRows={visibleCustomerMessages(demoRows,organizationId,active.id)} appendDemo={appendDemo} onBack={()=>setMobileThread(false)} onOpenCustomer={onOpenCustomer?()=>onOpenCustomer(active.id):undefined}/>}
   </div>:<div className={styles.blank}><MessageCircle size={44}/><strong>Choose a customer</strong><p>The customer’s email and private notes are kept separately.</p></div>}
  </div>
 </section>
}
function Conversation({organizationId,customer,smsEnabled,viewerUserId,focusRequest,demoRows,appendDemo,onBack,onOpenCustomer}:{organizationId:string;customer:Client;smsEnabled:boolean;viewerUserId?:string|null;focusRequest:number;demoRows:CustomerMessage[];appendDemo:(row:CustomerMessage)=>void;onBack:()=>void;onOpenCustomer?:()=>void}){
 const demo=organizationId==='demo', [rows,setRows]=useState<CustomerMessage[]>([]),[limit,setLimit]=useState(100),[loaded,setLoaded]=useState(demo),[busy,setBusy]=useState(false),[error,setError]=useState(''),[body,setBody]=useState(''),[mode,setMode]=useState<MessageComposeMode>('note'),[simulated,setSimulated]=useState(false),[simulateBody,setSimulateBody]=useState('');
 const [recipientConsent,setRecipientConsent]=useState(false),[sendNotice,setSendNotice]=useState('');
 const sendAttempt=useRef<{body:string;id:string}|null>(null);
 const composeInput=useRef<HTMLTextAreaElement>(null);
 const lock=useRef(false),request=useRef(0),history=useRef<HTMLDivElement>(null),isAlive=useRef(true),lastMessage=useRef(''),displayRows=demo?demoRows:rows;
 const load=useCallback(async()=>{
  if(demo)return;
  const sequence=++request.current;
  if(!db){if(isAlive.current){setError('Connect the HQ database before using shared conversations.');setLoaded(false)}return}
  try{
   const {data,error}=await db.from('customer_messages').select(fields).eq('organization_id',organizationId).eq('client_id',customer.id).order('created_at',{ascending:false}).order('id',{ascending:false}).range(0,limit-1);
   if(error)throw Error(error.code==='PGRST205'||error.code==='42P01'?'The shared messaging upgrade is not installed in this test database yet.':error.message);
   if(!isAlive.current||sequence!==request.current)return;
   setRows(visibleCustomerMessages((data||[]) as CustomerMessage[],organizationId,customer.id));setLoaded(true);setError('');
  }catch(e){if(isAlive.current&&sequence===request.current){setLoaded(false);setError(e instanceof Error?e.message:'Could not load this conversation.')}}
 },[demo,organizationId,customer.id,limit]);
 useEffect(()=>{isAlive.current=true;void load();const timer=demo?null:setInterval(()=>{if(document.visibilityState==='visible'&&!lock.current)void load()},20000);return()=>{isAlive.current=false;request.current++;if(timer)clearInterval(timer)}},[demo,load]);
 useEffect(()=>{const id=displayRows.at(-1)?.id||'';if(id&&id!==lastMessage.current){lastMessage.current=id;history.current?.scrollTo({top:history.current.scrollHeight,behavior:'auto'})}},[displayRows]);
 useEffect(()=>{if(focusRequest&&loaded)composeInput.current?.focus({preventScroll:true})},[focusRequest,loaded]);
 async function submit(){
  const invalid=messageBodyError(body);if(invalid){setError(invalid);return}if(!loaded||lock.current)return;
  const textReply=!demo&&smsEnabled&&mode==='reply';
  const phone=usSmsPhone(customer.phone);
  if(textReply){
   if(!phone||!recipientConsent)return setError('Confirm that the customer agreed to receive texts at the saved phone number.');
   if(!manualSmsBody(body))return setError('Keep texts to 1,200 characters.');
   if(!window.confirm('Send this text to '+customer.name+' at '+phone+'?'))return;
  }
  lock.current=true;setBusy(true);setError('');setSendNotice('');
  try{
   if(textReply){
    const {data:{session}}=await db!.auth.getSession();if(!session)throw Error('Sign in again before texting.');
    const previous=sendAttempt.current;
    const requestId=previous?.body===body?previous.id:crypto.randomUUID();
    sendAttempt.current={body,id:requestId};
    const res=await fetch('/api/messages/send',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({organizationId,clientId:customer.id,expectedPhone:phone,body,requestId,recipientConsent})});
    const result=await res.json().catch(()=>({}));
    if(!res.ok||result.accepted!==true)throw Error(result.error||'Text status is unconfirmed. Check before trying again.');
    if(isAlive.current){setRecipientConsent(false);setSendNotice(result.recorded?'Provider accepted the text; delivery is not confirmed.':'Provider accepted the text, but HQ could not save the record. Check the provider log; do not resend.');}
    sendAttempt.current=null;
    if(result.recorded)await load();
   }else if(demo)appendDemo(createDemoMessage(customer.id,body,mode,crypto.randomUUID(),new Date().toISOString()));
   else{
    const {data,error}=await db!.from('customer_messages').insert({organization_id:organizationId,client_id:customer.id,kind:composeMessageKind(mode,false),body:body.trim()}).select(fields).single();
    if(error||!data)throw Error(error?.message||'Could not confirm the saved record; refresh before retrying.');
    if(isAlive.current)setRows(prev=>visibleCustomerMessages([...prev.filter(m=>m.id!==data.id),data as CustomerMessage],organizationId,customer.id));
   }
   if(isAlive.current)setBody('');
  }catch(e){if(isAlive.current)setError(e instanceof Error?e.message:'Could not save the record.')}
  finally{lock.current=false;if(isAlive.current)setBusy(false)}
 }
 function simulate(){const invalid=messageBodyError(simulateBody);if(invalid){setError(invalid);return}try{appendDemo(createDemoMessage(customer.id,simulateBody,'simulate',crypto.randomUUID(),new Date().toISOString()));setSimulateBody('');setSimulated(false);setError('')}catch(e){setError(e instanceof Error?e.message:'Could not simulate message.')}}
 return <div className={styles.conversation} aria-label={'Conversation with '+customer.name}>
  <header className={styles.chatHead}><button className={styles.back} type="button" aria-label="Back to conversations" onClick={onBack}><ArrowLeft size={21}/></button><div className={styles.avatar}>{customer.name.trim().slice(0,2).toUpperCase()||'JT'}</div><div className={styles.chatTitle}><h3>{customer.name}</h3><span><Phone size={13}/> {customer.phone||'No phone on file'}</span></div>{onOpenCustomer&&<button type="button" className={styles.openCustomer} onClick={onOpenCustomer}>Customer record</button>}<button type="button" className={styles.refresh} onClick={()=>void load()} aria-label="Refresh conversation" title="Refresh conversation"><RefreshCw size={17}/></button></header>
  <div ref={history} className={styles.history} aria-label="Conversation history">
   {!demo&&!loaded&&!error&&<p className={styles.emptyList}>Loading shared conversation…</p>}
   {!demo&&displayRows.length>=limit&&<button type="button" className={styles.earlier} onClick={()=>setLimit(n=>n+100)}>Load earlier messages</button>}
   {loaded&&!displayRows.length&&<div className={styles.emptyHistory}><MessageCircle size={34}/><strong>No conversation records yet</strong><p>{demo?'Try a test reply or simulated incoming message.':'Start with a private team note or unsent reply draft.'}</p></div>}
   {displayRows.map(m=>{const internal=m.kind==='internal_note'||m.kind==='outbound_draft';const incoming=m.kind==='inbound'||m.kind==='demo_inbound';return <article key={m.id} className={styles.message} data-incoming={incoming} data-internal={internal} data-kind={m.kind}><div className={styles.messageMeta}>{internal&&<LockKeyhole size={13}/>}<strong>{messageKindLabel(m.kind)}</strong><time dateTime={m.created_at}>{dateLabel(m.created_at)}</time></div><p>{m.body}</p>{!incoming&&m.actor_id&&<span className={styles.actor}>{demo?'Demo team':m.actor_id===viewerUserId?'Saved by you':'Saved by authorized team member'}</span>}</article>})}
  </div>
  <div className={styles.composer}>{error&&<p role="alert" className={styles.error}>{error}</p>}
   {sendNotice&&<p role="status" className={styles.helper}>{sendNotice}</p>}
   <div className={styles.modes}><button type="button" aria-pressed={mode==='reply'} onClick={()=>setMode('reply')}><MessageCircle size={16}/> Customer reply</button><button type="button" aria-pressed={mode==='note'} onClick={()=>{setMode('note');setRecipientConsent(false)}}><StickyNote size={16}/> Internal note</button></div>
   <p className={styles.helper}>{mode==='note'?'Only authorized team members can read this note. It is never sent to the customer.':demo?'Test-only message. No customer receives anything.':smsEnabled?'Reply goes from the configured business texting number.':'Live SMS is disabled. Saving this draft does not send anything.'}</p>
   <label className={styles.composerLabel}>{mode==='note'?'Write an internal note':demo?'Write a test reply':smsEnabled?'Write a customer text':'Write an unsent reply draft'}<textarea ref={composeInput} value={body} onChange={e=>setBody(e.target.value)} rows={3} maxLength={MAX_MESSAGE_LENGTH} placeholder={mode==='note'?'Add context or handoff details for the team…':'Type your message…'} disabled={!loaded||busy}/></label>
   {!demo&&smsEnabled&&mode==='reply'&&<label className={styles.helper}><input type="checkbox" checked={recipientConsent} onChange={e=>setRecipientConsent(e.target.checked)}/> {customer.name} agreed to receive these texts at {customer.phone||'their saved phone number'}.</label>}
   <div className={styles.composeActions}><small>{body.length}/{MAX_MESSAGE_LENGTH}</small><button type="button" className={styles.send} disabled={!loaded||busy||!body.trim()||(!demo&&smsEnabled&&mode==='reply'&&(!recipientConsent||!usSmsPhone(customer.phone)))} onClick={()=>void submit()}>{mode==='note'?<StickyNote size={16}/>:demo||smsEnabled?<Send size={16}/>:<Archive size={16}/>} {mode==='note'?'Save team note':demo?'Send test message':smsEnabled?'Send text':'Save unsent draft'}</button></div>
   {demo&&<><button type="button" className={styles.simulate} onClick={()=>setSimulated(v=>!v)}>{simulated?'Cancel simulated incoming message':'Simulate incoming message'}</button>{simulated&&<div className={styles.simulateBox}><label>Simulated customer message<textarea rows={2} value={simulateBody} maxLength={MAX_MESSAGE_LENGTH} onChange={e=>setSimulateBody(e.target.value)} placeholder="Type a fictional customer reply…"/></label><button type="button" className={styles.send} disabled={!simulateBody.trim()} onClick={simulate}>Add simulated incoming</button></div>}</>}
  </div>
 </div>
}
