// Gmail is the source of truth; never persist mailbox bodies or tokens in HQ.
export const businessGmail = 'justtheguyguttersandexterior@gmail.com';
export const gmailRead = 'https://www.googleapis.com/auth/gmail.readonly';
export const gmailSend = 'https://www.googleapis.com/auth/gmail.send';
export const customerGmailScopes = 'openid email ' + gmailRead + ' ' + gmailSend;
const base='https://gmail.googleapis.com/gmail/v1/users/me';
export function customerEmail(value:string|null|undefined):string{
 const email=(value||'').trim().toLowerCase();
 return email.length<=254 && /^[a-z0-9][a-z0-9._%+\-]*@[a-z0-9][a-z0-9.\-]*\.[a-z]{2,63}$/.test(email)&&email!==businessGmail?email:'';
}
type Header={name:string;value:string};
type Part={mimeType?:string;filename?:string;headers?:Header[];parts?:Part[];body?:{data?:string}};
type GmailRow={id?:string;threadId?:string;internalDate?:string;snippet?:string;payload?:Part;labelIds?:string[]};
const safeId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
const messageId=(v:string)=>/^<[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~@-]{1,250}>$/.test(v)&&v.includes('@')?v:'';
const header=(m:GmailRow,k:string)=>m.payload?.headers?.find(h=>h.name.toLowerCase()===k)?.value?.trim()||'';
const oneAddress=(value:string)=>{
 const angle=value.match(/^(?:[^<>,;@]*?)<([^<>]+)>$/);
 const addr=(angle?.[1]||value).trim().toLowerCase();
 return /^[a-z0-9][a-z0-9._%+\-]*@[a-z0-9][a-z0-9.\-]*\.[a-z]{2,63}$/.test(addr)?addr:'';
};
const base64=(s:string)=>{const bytes=new TextEncoder().encode(s);let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out)};
function plain(part?:Part,depth=0):string{
 if(!part||depth>8||part.filename)return '';
 if(part.mimeType==='text/plain'&&part.body?.data&&part.body.data.length<=120000){
  try{return new TextDecoder().decode(Uint8Array.from(atob(part.body.data.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))).trim().slice(0,8000)}catch{return ''}
 }
 if(!part.mimeType?.startsWith('multipart/'))return '';
 for(const child of (part.parts||[]).slice(0,24)){const found=plain(child,depth+1);if(found)return found;}
 return '';
}
export type CustomerGmailMessage={id:string;threadId:string;messageId:string;subject:string;body:string;incoming:boolean;unread:boolean;timestamp:number};
export function parseCustomerMail(m:GmailRow,recipient:string):CustomerGmailMessage|null{
 if(!customerEmail(recipient)||!safeId(m.id)||!safeId(m.threadId)||m.labelIds?.some(l=>['SPAM','TRASH','DRAFT'].includes(l)))return null;
 const from=oneAddress(header(m,'from')),to=oneAddress(header(m,'to'));
 if(header(m,'cc')||header(m,'bcc'))return null;
 const incoming=from===recipient&&to===businessGmail;
 if(!incoming&&!(from===businessGmail&&to===recipient&&m.labelIds?.includes('SENT')))return null;
 const subject=header(m,'subject').replace(/[\r\n\x00-\x1f\x7f]/g,' ').trim();
 const replyTo=header(m,'reply-to');
 const replyAllowed=!incoming||!replyTo||oneAddress(replyTo)===recipient;
 return {id:m.id,threadId:m.threadId,messageId:replyAllowed&&subject.length>0&&subject.length<=160?messageId(header(m,'message-id')):'',subject:subject.slice(0,160)||'(No subject)',body:plain(m.payload)||m.snippet?.slice(0,1000)||'(No text preview)',incoming,unread:incoming&&Boolean(m.labelIds?.includes('UNREAD')),timestamp:Number(m.internalDate)||0};
}
class GmailHttpError extends Error{readonly status:number;constructor(status:number){super(status===401||status===403?'Reconnect business Gmail and allow the requested permissions.':'Gmail could not complete the request (HTTP '+status+').');this.status=status;}}
async function call(token:string,path:string,request:typeof fetch,init?:RequestInit){
 const res=await request(base+path,{...init,headers:{Authorization:'Bearer '+token,...init?.headers},cache:'no-store'});
 if(!res.ok)throw new GmailHttpError(res.status);
 return res.json();
}
export async function readCustomerGmail(token:string,recipient:string,request=fetch){
 if(!customerEmail(recipient))throw Error('Choose a valid customer email saved in HQ.');
 const query=new URLSearchParams({q:'{from:'+recipient+' to:'+recipient+'} -in:spam -in:trash -in:drafts',maxResults:'30'});
 const listed=await call(token,'/messages?'+query,request);
 const ids=[...new Set<string>((Array.isArray(listed.messages)?listed.messages:[]).slice(0,30).map((m:GmailRow)=>m?.id).filter(safeId))];
 const results:CustomerGmailMessage[]=[];
 for(let i=0;i<ids.length;i+=5){
  const batch=await Promise.all(ids.slice(i,i+5).map(async id=>{
   try{
    const path='/messages/'+id;
    const metadata=await call(token,path+'?format=metadata',request);
    if(!parseCustomerMail(metadata,recipient))return null;
    return parseCustomerMail(await call(token,path+'?format=full',request),recipient);
   }
   catch(e){if(e instanceof GmailHttpError&&e.status===404)return null;throw e;}
  }));
  for(const row of batch)if(row)results.push(row);
 }
 return results.sort((a,b)=>a.timestamp-b.timestamp);
}
export function buildCustomerMail(recipient:string,subject:string,body:string,reply?:Pick<CustomerGmailMessage,'messageId'|'threadId'|'subject'>){
 const clean=body.trim(), title=(reply?.subject||subject).trim();
 if(!customerEmail(recipient)||!clean||clean.length>4000||!title||title.length>160||/[\x00-\x1f\x7f]/.test(title))throw Error('Enter a valid recipient, subject and message.');
 if(reply&&(!messageId(reply.messageId)||!safeId(reply.threadId)))throw Error('Open this message in Gmail to reply.');
 // RFC 2047 encoded words kept short and folded, including Unicode.
 const chunks:string[]=[];let word='';
 for(const c of title){if(new TextEncoder().encode(word+c).length>39){chunks.push(word);word='';}word+=c;}if(word)chunks.push(word);
 const mime=['From: Just The Guy Gutters & Exteriors <'+businessGmail+'>','To: <'+recipient+'>','Subject: '+chunks.map(s=>'=?UTF-8?B?'+base64(s)+'?=').join('\r\n '),...(reply?['In-Reply-To: '+reply.messageId,'References: '+reply.messageId]:[]),'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',base64(clean).match(/.{1,76}/g)?.join('\r\n')||''].join('\r\n');
 return {raw:base64(mime).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),...(reply?{threadId:reply.threadId}:{})};
}
export async function sendCustomerGmail(token:string,payload:ReturnType<typeof buildCustomerMail>,request=fetch){
 try{
  const sent=await call(token,'/messages/send',request,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(safeId(sent.id))return sent.id;
 }catch(e){if(e instanceof GmailHttpError&&[400,401,403].includes(e.status))throw e;}
 throw Error('Gmail did not confirm sending. Check Sent mail before trying again.');
}
