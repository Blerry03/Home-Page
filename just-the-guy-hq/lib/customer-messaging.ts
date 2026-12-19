export const demoMessageStorageKey='jtg-hq-demo-customer-messages-v1';
export const MAX_MESSAGE_LENGTH=4000;
export type MessageKind='inbound'|'outbound'|'internal_note'|'outbound_draft'|'demo_outbound'|'demo_inbound';
export type CustomerMessage={id:string;organization_id:string;client_id:string;kind:MessageKind;body:string;actor_id:string|null;created_at:string};
export type MessageClient={id:string;organization_id:string;name:string;phone:string|null};
export type MessageComposeMode='reply'|'note';
export const messageBodyError=(body:string)=>!body.trim()?'Enter a message.':body.trim().length>MAX_MESSAGE_LENGTH?'Keep this message to 4,000 characters or less.':'';
export const composeMessageKind=(mode:MessageComposeMode,demo:boolean):MessageKind=>mode==='note'?'internal_note':demo?'demo_outbound':'outbound_draft';
export function messageKindLabel(kind:MessageKind){switch(kind){case 'inbound':return 'Customer';case 'outbound':return 'Team reply · delivery not verified';case 'internal_note':return 'Internal team note · not customer-facing';case 'outbound_draft':return 'Unsent reply draft · internal only';case 'demo_outbound':return 'Test reply · not delivered';case 'demo_inbound':return 'Simulated customer reply';}}
export function visibleCustomerMessages(messages:CustomerMessage[],org:string,clientId:string){
 return messages.filter(m=>m.organization_id===org&&m.client_id===clientId).sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id));
}
export function filterMessageClients<T extends MessageClient>(clients:T[],org:string,search:string){
 const needle=search.trim().toLocaleLowerCase('en-US'),digits=needle.replace(/\D/g,'');
 return clients.filter(c=>c.organization_id===org&&(!needle||c.name.toLocaleLowerCase('en-US').includes(needle)||(c.phone||'').toLocaleLowerCase('en-US').includes(needle)||(digits.length>=3&&(c.phone||'').replace(/\D/g,'').includes(digits)))).sort((a,b)=>a.name.localeCompare(b.name));
}
const demoFixture:CustomerMessage[]=[
 {id:'msg-c1-demo-1',organization_id:'demo',client_id:'c1',kind:'demo_inbound',body:'Could you send us an estimate for the gutters at Building A?',actor_id:null,created_at:'2026-12-15T15:05:00.000Z'},
 {id:'msg-c1-demo-2',organization_id:'demo',client_id:'c1',kind:'demo_outbound',body:'Absolutely. We can measure the building and confirm what is included in the quote.',actor_id:'demo-office',created_at:'2026-12-15T15:34:00.000Z'},
 {id:'msg-c1-demo-3',organization_id:'demo',client_id:'c1',kind:'internal_note',body:'Verify preferred gutter color and site-access instructions before finalizing the estimate.',actor_id:'demo-office',created_at:'2026-12-15T16:12:00.000Z'},
 {id:'msg-c2-demo-1',organization_id:'demo',client_id:'c2',kind:'demo_inbound',body:'Do you offer free estimates for new gutters and guards?',actor_id:null,created_at:'2026-12-16T14:20:00.000Z'},
];
export function exampleCustomerMessages(){return demoFixture.map(m=>({...m}));}
function isCustomerMessage(m:unknown):m is CustomerMessage{
 if(!m||typeof m!=='object')return false;
 const r=m as Record<string,unknown>;
 return ['id','organization_id','client_id','body','created_at'].every(k=>typeof r[k]==='string')&&['inbound','outbound','internal_note','outbound_draft','demo_outbound','demo_inbound'].includes(String(r.kind))&&(r.actor_id===null||typeof r.actor_id==='string')&&Number.isFinite(Date.parse(String(r.created_at)));
}
export function readDemoMessages(raw:string|null):CustomerMessage[]{
 if(raw===null)return exampleCustomerMessages();
 try{const rows:unknown=JSON.parse(raw);return Array.isArray(rows)?rows.filter(isCustomerMessage).filter(m=>m.organization_id==='demo'):[]}catch{return []}
}
export function createDemoMessage(clientId:string,body:string,mode:MessageComposeMode|'simulate',id:string,createdAt:string):CustomerMessage {
 const invalid=messageBodyError(body);if(invalid)throw Error(invalid);
 if(!id||!clientId||!Number.isFinite(Date.parse(createdAt)))throw Error('Invalid demo message.');
 return {id,organization_id:'demo',client_id:clientId,kind:mode==='simulate'?'demo_inbound':composeMessageKind(mode,true),body:body.trim(),actor_id:mode==='simulate'?null:'demo-office',created_at:createdAt};
}

export type ConversationPrefs={stars:string[];seen:[string,string][]};
export const emptyConversationPrefs:ConversationPrefs={stars:[],seen:[]};
export const conversationPrefsKey=(org:string,userId:string|null|undefined)=>'jtg-hq-inbox-prefs-v1:'+JSON.stringify([org,userId??null]);
export function readConversationPrefs(raw:string|null):ConversationPrefs{
 try{
  const v=JSON.parse(raw||'null');
  if(!v||typeof v!=='object')return emptyConversationPrefs;
  return {stars:Array.isArray(v.stars)?[...new Set<string>(v.stars.filter((id:unknown)=>typeof id==='string'))]:[],seen:Array.isArray(v.seen)?Array.from(new Map<string,string>(v.seen.filter((x:unknown)=>Array.isArray(x)&&x.length===2&&x.every(i=>typeof i==='string')))):[]};
 }catch{return emptyConversationPrefs;}
}
export function conversationRows<T extends MessageClient>(clients:T[],messages:CustomerMessage[],org:string,prefs:ConversationPrefs){
 const seen=new Map(prefs.seen),stars=new Set(prefs.stars);
 const perClient=new Map<string,{last?:CustomerMessage;inbound?:CustomerMessage}>();
 const newer=(m:CustomerMessage,old?:CustomerMessage)=>!old||m.created_at>old.created_at||m.created_at===old.created_at&&m.id>old.id;
 for(const row of messages){if(row.organization_id!==org)continue;const state=perClient.get(row.client_id)||{};if(newer(row,state.last))state.last=row;if((row.kind==='inbound'||row.kind==='demo_inbound')&&newer(row,state.inbound))state.inbound=row;perClient.set(row.client_id,state);}
 return clients.filter(c=>c.organization_id===org).map(client=>{
  const {last,inbound}=perClient.get(client.id)||{};
  return {client,last,inbound,starred:stars.has(client.id),unread:Boolean(inbound&&seen.get(client.id)!==inbound.id)};
 }).sort((a,b)=>Number(b.starred)-Number(a.starred)||(b.last?.created_at||'').localeCompare(a.last?.created_at||'')||a.client.name.localeCompare(b.client.name)||a.client.id.localeCompare(b.client.id));
}
