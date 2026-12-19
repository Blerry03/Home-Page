import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {admin} from './google-server';
import {smsUuid,usSmsPhone} from './customer-sms';
export function smsConfig(){
 const org=process.env.HQ_SMS_ORG_ID||'',account=process.env.HQ_TWILIO_ACCOUNT_SID||'',token=process.env.HQ_TWILIO_AUTH_TOKEN||'',from=usSmsPhone(process.env.HQ_SMS_FROM),webhook=process.env.HQ_SMS_WEBHOOK_URL||'';
 if(process.env.HQ_SMS_ENABLED!=='true'||!smsUuid.test(org)||!/^AC[a-f0-9]{32}$/i.test(account)||!token||!from||!/^https:\/\/[^/?#]+\/api\/messages\/inbound$/.test(webhook))return null;
 const allowlist=(process.env.HQ_SMS_TEST_RECIPIENTS||'').split(',').map(v=>usSmsPhone(v.trim())).filter((v):v is string=>Boolean(v));
 // No unrestricted sending without an explicit second production switch.
 const live=process.env.HQ_SMS_LIVE_RECIPIENTS==='true';
 if(!live&&!allowlist.length)return null;
 return {org,account,token,from,webhook,allowlist,live};
}
export async function smsActor(req:Request,org:string){
 const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!token||!url||!key)return null;
 const db=admin();const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user)return null;
 // Confirm membership using the user's own RLS-bound connection.
 const scoped=createClient(url,key,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:workspace,error:denied}=await scoped.from('organizations').select('id,owner_id').eq('id',org).maybeSingle();
 if(denied||!workspace)return null;
 if(workspace.owner_id!==user.id){
  const {data:ok,error:roleError}=await scoped.rpc('hq_is_admin',{target_organization:org});
  if(roleError||ok!==true)return null;
 }
 return {db,user};
}
export async function smallRequestBody(req:Request,max:number){
 const reader=req.body?.getReader();if(!reader)throw Error('Missing body.');
 const decoder=new TextDecoder();let length=0,text='';
 try{while(true){const {done,value}=await reader.read();if(done)return text+decoder.decode();length+=value.byteLength;if(length>max){await reader.cancel();throw Error('Request too large.');}text+=decoder.decode(value,{stream:true});}}
 finally{reader.releaseLock();}
}
