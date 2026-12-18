import {formatMoney,type CustomerDocument} from './customer-document.ts';
export type DemoSignatureKind='estimate'|'special-order'|'contract';
export type SpecialOrderAcknowledgment={enabled:boolean;details:string;maximumAmount?:number|null};
export type DemoSignature={kind:DemoSignatureKind;name:string;signedAt:string;documentNumber:string};
export type DemoSigningState={phase:'review'|'estimate-signing'|'special-order-signing'|'contract-signing'|'complete'|'estimate-declined'|'special-order-declined'|'contract-declined';estimate:DemoSignature|null;specialOrder:DemoSignature|null;contract:DemoSignature|null;specialOrderRequired:boolean};
export const createDemoSigningState=(specialOrderRequired=false):DemoSigningState=>({phase:'review',estimate:null,specialOrder:null,contract:null,specialOrderRequired});
export const initialDemoSigningState:DemoSigningState=createDemoSigningState();
export const normalizeDemoName=(name:string)=>name.trim().replace(/\s+/g,' ');
export function demoSignatureReady(typedName:string,sampleName:string,recordsConsent:boolean,signatureConsent:boolean){
 const name=normalizeDemoName(typedName),expected=normalizeDemoName(sampleName);
 return Boolean(expected&&name.toLocaleLowerCase('en-US')===expected.toLocaleLowerCase('en-US')&&recordsConsent&&signatureConsent);
}
export type DemoSigningAction={type:'start'|'decline'|'reset'}|{type:'sign';name:string;sampleName:string;recordsConsent:boolean;signatureConsent:boolean;documentNumber:string;signedAt:string};
export function demoSigningReducer(state:DemoSigningState,action:DemoSigningAction):DemoSigningState{
 if(action.type==='reset')return createDemoSigningState(state.specialOrderRequired);
 if(action.type==='start'&&state.phase==='review')return {...state,phase:'estimate-signing'};
 if(action.type==='decline'){
  if(state.phase==='review'||state.phase==='estimate-signing')return {...state,phase:'estimate-declined'};
  if(state.phase==='special-order-signing')return {...state,phase:'special-order-declined'};
  if(state.phase==='contract-signing')return {...state,phase:'contract-declined'};
  return state;
 }
 if(action.type!=='sign'||!demoSignatureReady(action.name,action.sampleName,action.recordsConsent,action.signatureConsent)||!Number.isFinite(Date.parse(action.signedAt)))return state;
 if(state.phase==='estimate-signing'&&!state.estimate&&action.documentNumber.trim())return {...state,phase:state.specialOrderRequired?'special-order-signing':'contract-signing',estimate:{kind:'estimate',name:normalizeDemoName(action.name),signedAt:action.signedAt,documentNumber:action.documentNumber}};
 if(state.phase==='special-order-signing'&&state.specialOrderRequired&&state.estimate&&!state.specialOrder&&action.documentNumber==='SPECIAL-ORDER-'+state.estimate.documentNumber&&Date.parse(action.signedAt)>=Date.parse(state.estimate.signedAt))return {...state,phase:'contract-signing',specialOrder:{kind:'special-order',name:normalizeDemoName(action.name),signedAt:action.signedAt,documentNumber:action.documentNumber}};
 if(state.phase==='contract-signing'&&state.estimate&&!state.contract&&action.documentNumber==='CONTRACT-'+state.estimate.documentNumber&&(!state.specialOrderRequired||state.specialOrder)&&Date.parse(action.signedAt)>=Date.parse(state.specialOrder?.signedAt||state.estimate.signedAt))return {...state,phase:'complete',contract:{kind:'contract',name:normalizeDemoName(action.name),signedAt:action.signedAt,documentNumber:action.documentNumber}};
 return state;
}
export type DemoSigningPacketContext={id:string;estimateId:string;number:string;version:string|number;contractText:string;specialOrder?:SpecialOrderAcknowledgment};
export const demoPacketKey='jtg-demo-signing-packets-v1';
export const demoReceiptsKey='jtg-demo-signing-receipts-v1';
export function readDemoSigningPacket(value:unknown,packetId:string){
 const isObject=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 if(!Array.isArray(value)||!packetId)return null;
 const p=value.find(x=>isObject(x)&&x.id===packetId);
 if(!isObject(p)||typeof p.id!=='string'||typeof p.estimateId!=='string'||typeof p.number!=='string'||!['string','number'].includes(typeof p.version)||typeof p.contractText!=='string'||!p.contractText.trim()||!isObject(p.scopeSnapshot))return null;
 const special=p.specialOrder;
 if(special!==undefined&&(!isObject(special)||typeof special.enabled!=='boolean'||typeof special.details!=='string'||(special.enabled&&!special.details.trim())||(special.maximumAmount!==undefined&&special.maximumAmount!==null&&(typeof special.maximumAmount!=='number'||!Number.isFinite(special.maximumAmount)||special.maximumAmount<0))))return null;
 const specialOrder=special&&isObject(special)?{enabled:special.enabled as boolean,details:String(special.details),maximumAmount:typeof special.maximumAmount==='number'?special.maximumAmount:null}:undefined;
 const s=p.scopeSnapshot;
 const strings=['number','title','issued','deadline','billTo','address','terms'];
 const numbers=['subtotal','discount','tax','total','paid','balance','deposit'];
 if(s.kind!=='estimate'||!['sent','approved','declined','paid'].includes(String(s.status))||strings.some(k=>typeof s[k]!=='string')||numbers.some(k=>typeof s[k]!=='number'||!Number.isFinite(s[k])||Number(s[k])<0)||!Array.isArray(s.lines)||s.number!==p.number||!String(s.billTo).trim())return null;
 if(s.lines.some(x=>!isObject(x)||['name','description'].some(k=>typeof x[k]!=='string')||typeof x.amount!=='number'||!Number.isFinite(x.amount)||x.amount<0||(s.showMeasurements!==false&&(typeof x.unit!=='string'||['quantity','unitPrice'].some(k=>typeof x[k]!=='number'||!Number.isFinite(x[k])||Number(x[k])<0)))))return null;
 return {context:{id:p.id,estimateId:p.estimateId,number:p.number,version:p.version as string|number,contractText:p.contractText,specialOrder},snapshot:s};
}
export function restoreDemoSigningReceipt(value:unknown,context:DemoSigningPacketContext,sampleName:string):DemoSigningState{
 const required=Boolean(context.specialOrder?.enabled),initial=createDemoSigningState(required);
 const candidates=Array.isArray(value)?value:value&&typeof value==='object'?Object.values(value):[];
 const record=candidates.find(r=>r&&r.packetId===context.id&&r.estimateId===context.estimateId&&r.number===context.number&&r.version===context.version);
 if(!record||!['review','estimate-signing','special-order-signing','contract-signing','complete','estimate-declined','special-order-declined','contract-declined'].includes(record.phase))return initial;
 const valid=(r:DemoSignature|null,kind:DemoSignatureKind)=>r&&r.kind===kind&&typeof r.name==='string'&&demoSignatureReady(r.name,sampleName,true,true)&&typeof r.signedAt==='string'&&Number.isFinite(Date.parse(r.signedAt))&&r.documentNumber===(kind==='estimate'?context.number:kind==='special-order'?'SPECIAL-ORDER-'+context.number:'CONTRACT-'+context.number);
 const estimate=valid(record.estimate,'estimate')?record.estimate:null,specialOrder=required&&valid(record.specialOrder,'special-order')?record.specialOrder:null,contract=valid(record.contract,'contract')?record.contract:null;
 const orderedSpecial=!required||Boolean(estimate&&specialOrder&&Date.parse(specialOrder.signedAt)>=Date.parse(estimate.signedAt));
 if(record.phase==='complete'&&estimate&&contract&&orderedSpecial&&Date.parse(contract.signedAt)>=Date.parse(specialOrder?.signedAt||estimate.signedAt))return {...initial,phase:'complete',estimate,specialOrder,contract};
 if((record.phase==='contract-signing'||record.phase==='contract-declined')&&estimate&&orderedSpecial&&!contract)return {...initial,phase:record.phase,estimate,specialOrder};
 if(required&&(record.phase==='special-order-signing'||record.phase==='special-order-declined')&&estimate&&!specialOrder&&!contract)return {...initial,phase:record.phase,estimate};
 if(record.phase==='estimate-declined'&&!estimate&&!specialOrder&&!contract)return {...initial,phase:'estimate-declined'};
 if(record.phase==='estimate-signing'&&!estimate&&!specialOrder&&!contract)return {...initial,phase:'estimate-signing'};
 return initial;
}

export const scopeAgreementText='Review the itemized work above. This sample signature accepts only the listed scope and price; the separate service contract is not signed with this step. Any additional work would need separate approval.';
export const electronicConsentText=(kind:DemoSignatureKind)=>'I consent to using electronic records and signatures for this sample '+(kind==='estimate'?'estimate scope':kind==='special-order'?'special-order materials acknowledgment':'service contract')+' and can read this document.';
export const signatureIntentText=(kind:DemoSignatureKind)=>kind==='estimate'?'I reviewed the listed scope and price, and intend my typed name to sign this demonstration estimate only.':kind==='special-order'?'I reviewed the separate sample special-order materials acknowledgment and intend my typed name to sign that acknowledgment separately. I understand that no cancellation rights are waived.':'I reviewed the separate sample contract outline and intend my typed name to sign this demonstration contract separately.';
export const specialOrderPolicyText='Sample acknowledgment only: Certain specifically identified materials, such as an unusual gutter color, may have limited supplier returnability or restocking fees. If cancellation occurs after any applicable cancellation period has expired, any recovery is limited to documented, reasonable, nonrecoverable material loss, only where permitted by applicable law. Any supplier returns, restocking refunds, resale, reuse or salvage proceeds/value are credited to reduce that loss; this acknowledgment is not an automatic charge, fixed penalty or blanket forfeiture. No applicable cancellation, rescission, refund or other consumer rights are waived or shortened.';
export const staticSpecialOrder:SpecialOrderAcknowledgment={enabled:true,details:'Sample custom-color gutter coil (unusual copper-tone finish). Confirm the actual supplier and its return or restocking policy in the real estimate before ordering; supplier returnability has not been verified in this demo.',maximumAmount:600};
export const demoContractSections=[
 {title:'Service scheduling and access',text:'Placeholder for appointment, site access and weather-related scheduling terms.'},
 {title:'Changes, payment and cancellation',text:'Placeholder for change-order, payment, deposit and cancellation provisions.'},
 {title:'Warranty and responsibilities',text:'Placeholder for warranties, homeowner and contractor responsibilities, and dispute resolution.'}
];
export function demoAgreementRecord(document:CustomerDocument,state:DemoSigningState,packet?:DemoSigningPacketContext,special?:SpecialOrderAcknowledgment){
 const acknowledgment=packet?.specialOrder||special;
 if(state.phase!=='complete'||!state.estimate||!state.contract||(state.specialOrderRequired&&(!state.specialOrder||!acknowledgment?.enabled)))return '';
 const receipt=(r:DemoSignature)=>['Typed signature: '+r.name,'Signed at (UTC): '+r.signedAt,'Electronic-record consent: '+electronicConsentText(r.kind),'Signature intent: '+signatureIntentText(r.kind)].join('\n');
 return ['DEMO AGREEMENT RECORD — NOT LEGAL EVIDENCE','Illustrative only. No live signature, submission, payment or approved legal terms. Browser-only record is editable and not an audit record.','Just The Guy Gutters and Exteriors','Packet: '+(packet?.id||'static demo')+' | Version: '+(packet?.version||1),'', 'DOCUMENT 1 — ESTIMATE SCOPE & PRICE','Estimate: '+document.number,'Title: '+document.title,'Issued: '+document.issued,'Expiration: '+document.deadline,'Customer: '+document.billTo,'Property: '+document.address,'',...document.lines.map(l=>[l.name,l.description,document.showMeasurements!==false&&typeof l.quantity==='number'&&typeof l.unitPrice==='number'?l.quantity+' '+l.unit+' × '+formatMoney(l.unitPrice)+' = '+formatMoney(l.amount):formatMoney(l.amount)].filter(Boolean).join('\n')),'','Subtotal: '+formatMoney(document.subtotal),'Discount: '+formatMoney(document.discount),'Tax: '+formatMoney(document.tax),'Total: '+formatMoney(document.total),'Deposit required: '+formatMoney(document.deposit),'','Estimate scope terms:',document.terms,scopeAgreementText,'',receipt(state.estimate),'',...(acknowledgment?.enabled&&state.specialOrder?['DOCUMENT 2 — SPECIAL-ORDER MATERIALS ACKNOWLEDGMENT','Acknowledgment: '+state.specialOrder.documentNumber,'Materials and supplier returnability (as disclosed):',acknowledgment.details,...(typeof acknowledgment.maximumAmount==='number'?['Disclosed maximum: '+formatMoney(acknowledgment.maximumAmount)+'; actual documented nonrecoverable loss may be lower. This is not an estimate-price addition or automatic charge.']:[]),specialOrderPolicyText,'',receipt(state.specialOrder),'']:[]),(state.specialOrderRequired?'DOCUMENT 3':'DOCUMENT 2')+' — SEPARATE SERVICE CONTRACT','Contract: '+state.contract.documentNumber,'Contract outline/text — sample only:',packet?.contractText||demoContractSections.map(s=>s.title+'\n'+s.text).join('\n\n'),'',receipt(state.contract),'','END OF DEMO RECORD'].join('\n');
}
