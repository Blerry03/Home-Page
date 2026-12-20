import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const senderEmail='justtheguyguttersandexterior@gmail.com';
export const sendScope='https://www.googleapis.com/auth/gmail.send';
export const gmailCallbackPath='/api/business-gmail/callback';
export const gmailCookie='__Secure-jtg-gmail-authorization';
export const gmailFlowSeconds=600;
type Flow={state:string;verifier:string;userId:string;orgId:string;expires:number};
export function gmailBase(value:string|undefined){
 if(!value)return null;
 try{const u=new URL(value);return u.protocol==='https:'&&u.pathname==='/'&&!u.username&&!u.password&&!u.search&&!u.hash?u.origin:null;}catch{return null;}
}
export function freshFlow(userId:string,orgId:string,now=Date.now()):Flow{
 return {state:randomBytes(32).toString('base64url'),verifier:randomBytes(32).toString('base64url'),userId,orgId,expires:now+gmailFlowSeconds*1000};
}
export function checkedFlow(raw:string,state:string|null,now=Date.now()):Flow{
 const p=JSON.parse(raw);
 if(!p||typeof p.expires!=='number'||p.expires<=now||p.expires>now+gmailFlowSeconds*1000||
    typeof p.userId!=='string'||typeof p.orgId!=='string'||typeof p.state!=='string'||typeof p.verifier!=='string'||
    !state||!/^[-\w]{43}$/.test(state)||!/^[-\w]{43}$/.test(p.state)||!/^[-\w]{43}$/.test(p.verifier)||
    !timingSafeEqual(Buffer.from(state),Buffer.from(p.state)))throw new Error('Invalid or expired Gmail authorization');
 return p;
}
export function gmailConsentUrl(clientId:string,base:string,flow:Flow){
 const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 u.search=new URLSearchParams({client_id:clientId,redirect_uri:base+gmailCallbackPath,response_type:'code',
  scope:'openid email '+sendScope,access_type:'offline',prompt:'consent',login_hint:senderEmail,state:flow.state,
  code_challenge_method:'S256',code_challenge:createHash('sha256').update(flow.verifier).digest('base64url')}).toString();
 return u.toString();
}
export function acceptsGmailScope(scope:unknown){
 if(typeof scope!=='string')return false;
 const scopes=scope.split(/\s+/);
 return scopes.includes(sendScope)&&scopes.every(s=>[sendScope,'openid','email','https://www.googleapis.com/auth/userinfo.email'].includes(s));
}
export function expectedSender(value:unknown){
 const user=value as {email?:unknown;email_verified?:unknown}|null;
 return user?.email_verified===true&&typeof user.email==='string'&&user.email.toLowerCase()===senderEmail;
}
