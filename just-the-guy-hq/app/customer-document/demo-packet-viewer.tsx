'use client';
import {useEffect,useState} from 'react';
import {type CustomerDocument} from '../../lib/customer-document';
import {demoPacketKey,readDemoSigningPacket,demoReceiptsKey,restoreDemoSigningReceipt,type DemoSigningState,type DemoSigningPacketContext} from '../../lib/customer-signing-demo';
import CustomerDocumentView from './viewer';
export default function DemoPacketViewer({packetId}:{packetId:string}){
 const [result,setResult]=useState<{document:CustomerDocument;context:DemoSigningPacketContext;initialState:DemoSigningState}|null|undefined>(undefined);
 useEffect(()=>{try{
  const parsed=readDemoSigningPacket(JSON.parse(localStorage.getItem(demoPacketKey)||'[]'),packetId);
  setResult(parsed?{document:parsed.snapshot as unknown as CustomerDocument,context:parsed.context,initialState:restoreDemoSigningReceipt(JSON.parse(localStorage.getItem(demoReceiptsKey)||'[]'),parsed.context,String(parsed.snapshot.billTo))}:null);
 }catch{setResult(null)}},[packetId]);
 if(result===undefined)return <p style={{padding:24,fontFamily:'system-ui'}}>Loading demo signing packet…</p>;
 return <CustomerDocumentView key={packetId} document={result?.document||null} demo packetContext={result?.context} signingInitialState={result?.initialState}/>;
}
