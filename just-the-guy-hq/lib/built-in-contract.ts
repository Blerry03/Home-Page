import type {CustomerDocument} from './customer-document';
import {RESIDENTIAL_AGREEMENT_REVIEW} from './residential-agreement-review.ts';
import {formatMoney} from './customer-document.ts';
import {normalizedSpecialOrder,specialOrderError,noSpecialOrder,type SpecialOrderDraft} from './special-order.ts';

export const BUILT_IN_CONTRACT_REVISION='JTG-RESIDENTIAL-REVIEW-2';
export const demoSigningPacketsKey='jtg-demo-signing-packets-v1';
export type SigningEstimateIdentity={id:string;number:string;title:string};
export type DemoSigningPacket={id:string;estimateId:string;number:string;title:string;scopeSnapshot:CustomerDocument;contractText:string;version:number;createdAt:string;specialOrder?:SpecialOrderDraft;contractRevision?:string};
type SigningStorage=Pick<Storage,'getItem'|'setItem'>;

/** Attorney-review preview only. Never use as a live approved contract. */
export function defaultContract(scope:CustomerDocument):string{
 const fields:Record<string,string>={CUSTOMER:scope.billTo||'To be specified',ADDRESS:scope.address||'To be specified',ESTIMATE:scope.number+' — '+scope.title,PRICE:formatMoney(scope.total)};
 const body=RESIDENTIAL_AGREEMENT_REVIEW.replace(/\{\{(CUSTOMER|ADDRESS|ESTIMATE|PRICE)\}\}/g,(_match,field:string)=>fields[field]??'');
 return [
  'DEMONSTRATION ONLY — attorney-review draft; not an approved or binding service contract.',
  'Template revision: '+BUILT_IN_CONTRACT_REVISION,
  body,
  'NOT FOR CUSTOMER USE — Verify the contractor, license, project terms, disclosures, and signatures before activation.'
 ].join('\n\n');
}
export function contractDraftKey(organizationId:string,estimateId:string){return 'jtg-signing-contract-draft:'+organizationId+':'+estimateId}
export function demoContractText(storage:SigningStorage,estimateId:string,scope:CustomerDocument):string{
 const saved=storage.getItem(contractDraftKey('demo',estimateId));
 return saved?.trim()||defaultContract(scope);
}
/** Explicit demo preparation only; do not call for a live customer. Does not send anything. */
export function prepareDemoSigningPacket(storage:SigningStorage,estimate:SigningEstimateIdentity,scope:CustomerDocument,specialOrder:SpecialOrderDraft,contractText?:string):string{
 if(scope.kind!=='estimate'||scope.number!==estimate.number)throw Error('The saved estimate does not match the signing packet.');
 const error=specialOrderError(specialOrder);if(error)throw Error(error);
 const text=(contractText?.trim()||demoContractText(storage,estimate.id,scope)).trim();
 const packets=JSON.parse(storage.getItem(demoSigningPacketsKey)||'[]') as DemoSigningPacket[];
 if(!Array.isArray(packets))throw Error('Saved demo agreement history is unavailable; no packet was changed.');
 const latest=packets.filter(p=>p.estimateId===estimate.id).sort((a,b)=>b.version-a.version)[0];
 const normalized=normalizedSpecialOrder(specialOrder);
 if(latest&&JSON.stringify(latest.scopeSnapshot)===JSON.stringify(scope)&&latest.contractText===text&&JSON.stringify(normalizedSpecialOrder(latest.specialOrder||noSpecialOrder))===JSON.stringify(normalized))return latest.id;
 const packet:DemoSigningPacket={id:crypto.randomUUID(),estimateId:estimate.id,number:estimate.number,title:estimate.title,scopeSnapshot:scope,contractText:text,...(text===defaultContract(scope)?{contractRevision:BUILT_IN_CONTRACT_REVISION}:{}),...(normalized.enabled?{specialOrder:normalized}:{}),version:(latest?.version||0)+1,createdAt:new Date().toISOString()};
 storage.setItem(demoSigningPacketsKey,JSON.stringify([...packets,packet]));
 return packet.id;
}
