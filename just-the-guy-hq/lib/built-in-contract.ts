import type {CustomerDocument} from './customer-document';
import {formatMoney} from './customer-document.ts';
import {normalizedSpecialOrder,specialOrderError,noSpecialOrder,type SpecialOrderDraft} from './special-order.ts';

export const BUILT_IN_CONTRACT_REVISION='JTG-SERVICE-PREVIEW-1';
export const demoSigningPacketsKey='jtg-demo-signing-packets-v1';
export type SigningEstimateIdentity={id:string;number:string;title:string};
export type DemoSigningPacket={id:string;estimateId:string;number:string;title:string;scopeSnapshot:CustomerDocument;contractText:string;version:number;createdAt:string;specialOrder?:SpecialOrderDraft;contractRevision?:string};
type SigningStorage=Pick<Storage,'getItem'|'setItem'>;

/** Attorney-review preview only. Never use as a live approved contract. */
export function defaultContract(scope:CustomerDocument):string{
 return [
  'DEMONSTRATION ONLY — attorney-review draft; not an approved or binding service contract.',
  'JUST THE GUY GUTTERS & EXTERIORS | SERVICE AGREEMENT',
  'Template revision: '+BUILT_IN_CONTRACT_REVISION,
  '1. Parties and project\nContractor: Just The Guy Gutters & Exteriors. Customer: '+(scope.billTo||'To be specified')+'. Service address: '+(scope.address||'To be specified')+'. Related estimate: '+scope.number+' — '+scope.title+'.',
  '2. Scope and payment\nThe separately accepted estimate defines the work and price ('+formatMoney(scope.total)+'). Any deposit, payment schedule, financing or other payment conditions must be disclosed and agreed in writing. Unless otherwise agreed in writing, payment is due on completion, subject to applicable law. Amounts are subject only to agreed written changes and applicable law.',
  '3. Scheduling and access\nScheduling is subject to weather, safety, material availability and site conditions. The customer will provide safe, reasonable access, secure pets, and disclose known hazards. The contractor will take reasonable measures to protect property and communicate material delays. Ordinary job-related questions are included. Additional work, material costs or a change in price requires a written change order accepted before proceeding.',
  '4. Existing conditions and cleanup\nContractor will perform the agreed work with reasonable care and clean up work-related debris as agreed. Concealed defects, rot, structural deficiencies, water damage, previous improper work, deterioration and work outside the agreed scope require review and written authorization before additional charges. If unsafe or materially different conditions arise, the contractor may pause affected work and document options. The customer may approve a change, decline correction where safe and lawful, or terminate affected work. Immediate protective measures must be lawful, reasonable and documented. Amounts due on termination are limited to agreed work performed and allowable documented costs, less credits and payments. Nothing excludes responsibility for defective work or contractor negligence.',
  '5. Cancellation and special-order materials\nDeposits are credited toward the agreed project price. Applicable statutory cancellation and refund rights control. When permitted by law, after those rights expire, any cancellation-related charge is limited to reasonable, documented, genuinely nonrecoverable project-specific costs, with recoverable return, resale, reuse or salvage value credited and no double recovery or automatic forfeiture. A specifically marked special-order estimate has a separate acknowledgment describing the materials and any disclosed maximum. This agreement does not waive cancellation rights.',
  '6. Warranty, licensing and notices\nExterior services are intended to improve performance and do not guarantee prevention of water intrusion, flooding, ice dams, mold, erosion or structural movement caused by conditions outside the agreed scope. The parties must receive the actual applicable warranty and exclusions, any required license, permit and insurance information, statutory notices and cancellation forms. The specific terms and disclosures are not finalized in this demonstration. No implied waiver of legal rights or remedies.',
  '7. Agreement and signatures\nThe estimate scope acceptance and service agreement are separate records. Each party must receive the full agreed documents and legally required notices, and sign through an approved process. Any amendments must be agreed in writing. This preview does not constitute an agreement or legal signature.',
  'NOT FOR CUSTOMER USE — Legal review, applicable notices, verified identity, contractor signature and durable customer copies are required before activation.'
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
