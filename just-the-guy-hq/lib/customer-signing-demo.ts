import {formatMoney,type CustomerDocument} from './customer-document.ts';
export type DemoSignature={kind:'estimate'|'contract';name:string;signedAt:string;documentNumber:string};
export type DemoSigningState={phase:'review'|'estimate-signing'|'contract-signing'|'complete'|'estimate-declined'|'contract-declined';estimate:DemoSignature|null;contract:DemoSignature|null};
export const initialDemoSigningState:DemoSigningState={phase:'review',estimate:null,contract:null};
export const normalizeDemoName=(name:string)=>name.trim().replace(/\s+/g,' ');
export function demoSignatureReady(typedName:string,sampleName:string,recordsConsent:boolean,signatureConsent:boolean){
 const name=normalizeDemoName(typedName),expected=normalizeDemoName(sampleName);
 return Boolean(expected&&name.toLocaleLowerCase('en-US')===expected.toLocaleLowerCase('en-US')&&recordsConsent&&signatureConsent);
}
export type DemoSigningAction={type:'start'|'decline'|'reset'}|{type:'sign';name:string;sampleName:string;recordsConsent:boolean;signatureConsent:boolean;documentNumber:string;signedAt:string};
export function demoSigningReducer(state:DemoSigningState,action:DemoSigningAction):DemoSigningState{
 if(action.type==='reset')return initialDemoSigningState;
 if(action.type==='start'&&state.phase==='review')return {...state,phase:'estimate-signing'};
 if(action.type==='decline'){
  if(state.phase==='review'||state.phase==='estimate-signing')return {...state,phase:'estimate-declined'};
  if(state.phase==='contract-signing')return {...state,phase:'contract-declined'};
  return state;
 }
 if(action.type!=='sign'||!demoSignatureReady(action.name,action.sampleName,action.recordsConsent,action.signatureConsent)||!Number.isFinite(Date.parse(action.signedAt)))return state;
 if(state.phase==='estimate-signing'&&!state.estimate)return {phase:'contract-signing',estimate:{kind:'estimate',name:normalizeDemoName(action.name),signedAt:action.signedAt,documentNumber:action.documentNumber},contract:null};
 if(state.phase==='contract-signing'&&state.estimate&&!state.contract)return {...state,phase:'complete',contract:{kind:'contract',name:normalizeDemoName(action.name),signedAt:action.signedAt,documentNumber:action.documentNumber}};
 return state;
}
export type DemoSigningPacketContext={id:string;estimateId:string;number:string;version:string|number;contractText:string};
export const demoPacketKey='jtg-demo-signing-packets-v1';
export const demoReceiptsKey='jtg-demo-signing-receipts-v1';
export function readDemoSigningPacket(value:unknown,packetId:string){
 const isObject=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 if(!Array.isArray(value)||!packetId)return null;
 const p=value.find(x=>isObject(x)&&x.id===packetId);
 if(!isObject(p)||typeof p.id!=='string'||typeof p.estimateId!=='string'||typeof p.number!=='string'||!['string','number'].includes(typeof p.version)||typeof p.contractText!=='string'||!p.contractText.trim()||!isObject(p.scopeSnapshot))return null;
 const s=p.scopeSnapshot;
 const strings=['number','title','issued','deadline','billTo','address','terms'];
 const numbers=['subtotal','discount','tax','total','paid','balance','deposit'];
 if(s.kind!=='estimate'||!['sent','approved','declined','paid'].includes(String(s.status))||strings.some(k=>typeof s[k]!=='string')||numbers.some(k=>typeof s[k]!=='number'||!Number.isFinite(s[k])||Number(s[k])<0)||!Array.isArray(s.lines)||s.number!==p.number||!String(s.billTo).trim())return null;
 if(s.lines.some(x=>!isObject(x)||['name','description','unit'].some(k=>typeof x[k]!=='string')||['quantity','unitPrice','amount'].some(k=>typeof x[k]!=='number'||!Number.isFinite(x[k])||Number(x[k])<0)))return null;
 return {context:{id:p.id,estimateId:p.estimateId,number:p.number,version:p.version as string|number,contractText:p.contractText},snapshot:s};
}
export function restoreDemoSigningReceipt(value:unknown,context:DemoSigningPacketContext,sampleName:string):DemoSigningState{
 const candidates=Array.isArray(value)?value:value&&typeof value==='object'?Object.values(value):[];
 const record=candidates.find(r=>r&&r.packetId===context.id&&r.estimateId===context.estimateId&&r.number===context.number&&r.version===context.version);
 if(!record||!['review','estimate-signing','contract-signing','complete','estimate-declined','contract-declined'].includes(record.phase))return initialDemoSigningState;
 const valid=(r:DemoSignature|null,kind:'estimate'|'contract')=>r&&r.kind===kind&&typeof r.name==='string'&&demoSignatureReady(r.name,sampleName,true,true)&&typeof r.signedAt==='string'&&Number.isFinite(Date.parse(r.signedAt))&&r.documentNumber===(kind==='estimate'?context.number:'CONTRACT-'+context.number);
 const estimate=valid(record.estimate,'estimate')?record.estimate:null,contract=valid(record.contract,'contract')?record.contract:null;
 if(record.phase==='complete'&&estimate&&contract&&Date.parse(contract.signedAt)>=Date.parse(estimate.signedAt))return {phase:'complete',estimate,contract};
 if((record.phase==='contract-signing'||record.phase==='contract-declined')&&estimate&&!contract)return {phase:record.phase,estimate,contract:null};
 if(record.phase==='estimate-declined'&&!estimate&&!contract)return {phase:'estimate-declined',estimate:null,contract:null};
 if(record.phase==='estimate-signing'&&!estimate&&!contract)return {phase:'estimate-signing',estimate:null,contract:null};
 return initialDemoSigningState;
}

export const scopeAgreementText='Review the itemized work above. This sample signature accepts only the listed scope and price; the separate service contract is not signed with this step. Any additional work would need separate approval.';
export const electronicConsentText=(kind:'estimate'|'contract')=>'I consent to using electronic records and signatures for this sample '+(kind==='estimate'?'estimate scope':'service contract')+' and can read this document.';
export const signatureIntentText=(kind:'estimate'|'contract')=>kind==='estimate'?'I reviewed the listed scope and price, and intend my typed name to sign this demonstration estimate only.':'I reviewed the separate sample contract outline and intend my typed name to sign this demonstration contract separately.';
export const demoContractSections=[
 {title:'Service scheduling and access',text:'Placeholder for appointment, site access and weather-related scheduling terms.'},
 {title:'Changes, payment and cancellation',text:'Placeholder for change-order, payment, deposit and cancellation provisions.'},
 {title:'Warranty and responsibilities',text:'Placeholder for warranties, homeowner and contractor responsibilities, and dispute resolution.'}
];
export function demoAgreementRecord(document:CustomerDocument,state:DemoSigningState,packet?:DemoSigningPacketContext){
 if(state.phase!=='complete'||!state.estimate||!state.contract)return '';
 const receipt=(r:DemoSignature)=>['Typed signature: '+r.name,'Signed at (UTC): '+r.signedAt,'Electronic-record consent: '+electronicConsentText(r.kind),'Signature intent: '+signatureIntentText(r.kind)].join('\n');
 return ['DEMO AGREEMENT RECORD — NOT LEGAL EVIDENCE','Illustrative only. No live signature, submission, payment or approved legal terms. Browser-only record is editable and not an audit record.','Just The Guy Gutters and Exteriors','Packet: '+(packet?.id||'static demo')+' | Version: '+(packet?.version||1),'', 'DOCUMENT 1 — ESTIMATE SCOPE & PRICE','Estimate: '+document.number,'Title: '+document.title,'Issued: '+document.issued,'Expiration: '+document.deadline,'Customer: '+document.billTo,'Property: '+document.address,'',...document.lines.map(l=>[l.name,l.description,l.quantity+' '+l.unit+' × '+formatMoney(l.unitPrice)+' = '+formatMoney(l.amount)].filter(Boolean).join('\n')),'','Subtotal: '+formatMoney(document.subtotal),'Discount: '+formatMoney(document.discount),'Tax: '+formatMoney(document.tax),'Total: '+formatMoney(document.total),'Deposit required: '+formatMoney(document.deposit),'','Estimate scope terms:',document.terms,scopeAgreementText,'',receipt(state.estimate),'','DOCUMENT 2 — SEPARATE SERVICE CONTRACT','Contract: '+state.contract.documentNumber,'Contract outline/text — sample only:',packet?.contractText||demoContractSections.map(s=>s.title+'\n'+s.text).join('\n\n'),'',receipt(state.contract),'','END OF DEMO RECORD'].join('\n');
}
