import {demoPacketKey,demoReceiptsKey,readDemoSigningPacket,restoreDemoSigningReceipt,type DemoSigningState} from './customer-signing-demo.ts';
export const demoSigningReadKey='jtg-demo-signing-alerts-read-v1';
export const demoSigningDismissedKey='jtg-demo-signing-alerts-dismissed-v1';
export type SigningAlert={packetId:string;estimateNumber:string;signer:string;completedAt:string;specialOrder:boolean};
export type SignatureRecord={packetId:string;estimateNumber:string;version:number|string;customer:string;title:string;createdAt:string;phase:DemoSigningState['phase'];completedAt?:string;signer?:string;specialOrder:boolean};
export function signingRecords(packets:unknown,receipts:unknown):SignatureRecord[]{
 if(!Array.isArray(packets))return [];
 const index=new Map<string,unknown>();
 for(const p of packets)if(p&&typeof p.id==='string'&&!index.has(p.id))index.set(p.id,p);
 const results:SignatureRecord[]=[];
 for(const [id,entry] of index){
  const packet=readDemoSigningPacket([entry],id);
  if(!packet)continue;
  const state=restoreDemoSigningReceipt(receipts,packet.context,String(packet.snapshot.billTo));
  const rawCreated=(entry as {createdAt?:unknown}).createdAt;
  const createdAt=typeof rawCreated==='string'&&Number.isFinite(Date.parse(rawCreated))?rawCreated:'';
  results.push({packetId:id,estimateNumber:packet.context.number,version:packet.context.version,customer:String(packet.snapshot.billTo),title:String(packet.snapshot.title),createdAt,phase:state.phase,specialOrder:state.specialOrderRequired,...(state.phase==='complete'&&state.contract?{completedAt:state.contract.signedAt,signer:state.contract.name}:{})});
 }
 return results.sort((a,b)=>(Date.parse(b.completedAt||b.createdAt)||0)-(Date.parse(a.completedAt||a.createdAt)||0)||a.packetId.localeCompare(b.packetId));
}
function alertsFromRecords(records:SignatureRecord[]):SigningAlert[]{return records.flatMap(r=>r.completedAt&&r.signer?[{packetId:r.packetId,estimateNumber:r.estimateNumber,signer:r.signer,completedAt:r.completedAt,specialOrder:r.specialOrder}]:[]);}
export function completedSigningAlerts(packets:unknown,receipts:unknown):SigningAlert[]{return alertsFromRecords(signingRecords(packets,receipts));}
export function readSigningAlerts(storage:Pick<Storage,'getItem'>){
 const parse=(key:string):unknown=>{try{return JSON.parse(storage.getItem(key)||'null');}catch{return null;}};
 const ids=(key:string)=>{const value=parse(key);return Array.isArray(value)?value.filter((id):id is string=>typeof id==='string'):[];};
 const records=signingRecords(parse(demoPacketKey),parse(demoReceiptsKey)),dismissed=ids(demoSigningDismissedKey),hidden=new Set(dismissed);
 return {records,alerts:alertsFromRecords(records).filter(a=>!hidden.has(a.packetId)),read:ids(demoSigningReadKey),dismissed};
}
export const demoSigningHref=(packetId:string)=>'/customer-document?demo=estimate&packet='+encodeURIComponent(packetId);
