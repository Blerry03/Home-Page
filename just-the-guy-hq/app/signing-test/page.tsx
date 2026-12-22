import type {Metadata} from 'next';
import TestSigner from './signer';
export const metadata:Metadata={title:'Signing test | Just The Guy HQ',robots:{index:false,follow:false},referrer:'no-referrer'};
export default function Page(){return <TestSigner/>;}
