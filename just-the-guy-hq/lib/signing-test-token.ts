import {createHmac,timingSafeEqual} from 'node:crypto';

export const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const day=24*60*60_000;

const mac=(key:string,payload:string)=>createHmac('sha256',key).update('jtg-hq-email-signing-test:v1:'+payload).digest('base64url');

export function issueSigningTestToken(packet:string,key:string,now=Date.now()){
 if(!uuid.test(packet)||!key)throw Error('Cannot issue signing test link.');
 const payload=packet+'.'+(now+day);
 return payload+'.'+mac(key,payload);
}
export function verifySigningTestToken(token:unknown,key:string,now=Date.now()){
 if(typeof token!=='string'||token.length>120||!key)return null;
 const [packet,expires,signature,...rest]=token.split('.');
 if(rest.length||!uuid.test(packet??'')||!/^\d{13}$/.test(expires??'')||!/^[A-Za-z0-9_-]{43}$/.test(signature??''))return null;
 const time=Number(expires);
 if(time<=now||time>now+day)return null;
 const expected=Buffer.from(mac(key,packet+'.'+expires));
 return timingSafeEqual(expected,Buffer.from(signature))?packet:null;
}
