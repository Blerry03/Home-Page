import 'server-only';
import { decrypt } from './google-server';
import { acceptsGmailScope, expectedSender, gmailBase, gmailCallbackPath } from './business-gmail-oauth';
import type { SupabaseClient } from '@supabase/supabase-js';

export const gmailPreviewOrigin='https://home-page-git-hq-reliability-dec17-just-the-guy.vercel.app';
const testDatabase='https://nzhdqcencihzzkkdsbhf.supabase.co';
export function gmailPreviewEnabled(){
 return (process.env.VERCEL_ENV==='preview'||process.env.VERCEL_TARGET_ENV==='preview')&&process.env.HQ_BUSINESS_GMAIL_ENABLED?.trim()==='true';
}
export function gmailSetupChecks(){
 const base=gmailBase(process.env.HQ_GMAIL_BASE_URL?.trim());
 return {
  preview:process.env.VERCEL_ENV==='preview'||process.env.VERCEL_TARGET_ENV==='preview',
  enabled:process.env.HQ_BUSINESS_GMAIL_ENABLED?.trim()==='true',
  approvedReturnUrl:base===gmailPreviewOrigin,
  approvedTestDatabase:process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/,'')===testDatabase,
  clientId:Boolean(process.env.HQ_GMAIL_CLIENT_ID?.trim()),
  clientSecret:Boolean(process.env.HQ_GMAIL_CLIENT_SECRET?.trim()),
  encryptionKey:Boolean(process.env.GOOGLE_TOKEN_ENCRYPTION_KEY?.trim()),
  databaseKey:Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
 };
}
export function gmailSettings(){
 if(!Object.values(gmailSetupChecks()).every(Boolean))return null;
 return {base:gmailPreviewOrigin,id:process.env.HQ_GMAIL_CLIENT_ID!.trim(),secret:process.env.HQ_GMAIL_CLIENT_SECRET!.trim()};
}
export class GmailConnectionError extends Error {}
async function tokenRequest(params:URLSearchParams){
 const settings=gmailSettings();
 if(!settings)throw new GmailConnectionError('Business Gmail is not configured for this preview.');
 params.set('client_id',settings.id);
 params.set('client_secret',settings.secret);
 const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:params,cache:'no-store',signal:AbortSignal.timeout(12000)});
 const data=await response.json().catch(()=>null);
 if(!response.ok||typeof data?.access_token!=='string')throw new GmailConnectionError('Business Gmail access is unavailable. Reconnect it from HQ.');
 return data as {access_token:string;refresh_token?:string;scope?:string};
}
export async function verifySender(accessToken:string){
 const response=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+accessToken},cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(!response.ok||!expectedSender(await response.json().catch(()=>null)))throw new GmailConnectionError('Connect the verified Just The Guy business Gmail account.');
}
export async function completeAuthorization(code:string,verifier:string){
 const settings=gmailSettings();
 if(!settings)throw new GmailConnectionError('Business Gmail is not configured for this preview.');
 const token=await tokenRequest(new URLSearchParams({code,code_verifier:verifier,grant_type:'authorization_code',redirect_uri:settings.base+gmailCallbackPath}));
 if(!acceptsGmailScope(token.scope)||!token.refresh_token)throw new GmailConnectionError('Google did not grant send-only offline access. No connection was saved.');
 await verifySender(token.access_token);
 return token.refresh_token;
}
export async function businessGmailAccess(db:SupabaseClient,orgId:string){
 const {data,error}=await db.from('hq_business_gmail_connections').select('refresh_token_ciphertext').eq('organization_id',orgId).maybeSingle();
 if(error||!data?.refresh_token_ciphertext)throw new GmailConnectionError('Connect business Gmail in HQ before sending.');
 const tokens=await tokenRequest(new URLSearchParams({grant_type:'refresh_token',refresh_token:decrypt(data.refresh_token_ciphertext)}));
 if(tokens.scope&&!acceptsGmailScope(tokens.scope))throw new GmailConnectionError('Reconnect business Gmail with send-only access.');
 await verifySender(tokens.access_token);
 return tokens.access_token;
}
