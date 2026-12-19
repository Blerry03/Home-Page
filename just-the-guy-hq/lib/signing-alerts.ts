import {demoPacketKey,demoReceiptsKey,readDemoSigningPacket,restoreDemoSigningReceipt} from './customer-signing-demo.ts';
export const demoSigningReadKey='jtg-demo-signing-alerts-read-v1';
export type SigningAlert={packetId:string;estimateNumber:string;signer:string;completedAt:string;specialOrder:boolean};
export function completedSigningAlerts(packets:unknown,receipts:unknown):SigningAlert[]{
 if(!Array.isArray(packets))return [];
 const ids=new Set(packets.flatMap(p=>p&&typeof p.id==='string'?[p.id]:[]));
 const alerts:SigningAlert[]=[];
 for(const id of ids){
  const packet=readDemoSigningPacket(packets,id);
  if(!packet)continue;
  const state=restoreDemoSigningReceipt(receipts,packet.context,String(packet.snapshot.billTo));
  if(state.phase!=='complete'||!state.contract)continue;
  alerts.push({packetId:id,estimateNumber:packet.context.number,signer:state.contract.name,completedAt:state.contract.signedAt,specialOrder:state.specialOrderRequired});
 }
 return alerts.sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt)||a.packetId.localeCompare(b.packetId));
}
export function readSigningAlerts(storage:Pick<Storage,'getItem'>){
 const parse=(key:string):unknown=>{try{return JSON.parse(storage.getItem(key)||'null');}catch{return null;}};
 const read=parse(demoSigningReadKey);
 return {alerts:completedSigningAlerts(parse(demoPacketKey),parse(demoReceiptsKey)),read:Array.isArray(read)?read.filter((id):id is string=>typeof id==='string'):[]};
}
