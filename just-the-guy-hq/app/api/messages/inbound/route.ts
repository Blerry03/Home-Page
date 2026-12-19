import twilio from 'twilio';
import {admin} from '../../../../lib/google-server';
import {smallRequestBody,smsConfig} from '../../../../lib/customer-sms-server';
import {smsOptOut,smsSid,usSmsPhone} from '../../../../lib/customer-sms';
export const runtime='nodejs';
const ok=()=>new Response('<Response/>',{headers:{'Content-Type':'text/xml; charset=utf-8','Cache-Control':'no-store'}});
export async function POST(req:Request){
 const config=smsConfig();if(!config)return new Response(null,{status:404});
 try{
  if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')return new Response(null,{status:415});
  const form=new URLSearchParams(await smallRequestBody(req,32768));
  const params=Object.create(null) as Record<string,string>;
  for(const [k,v] of form){if(Object.hasOwn(params,k))return new Response(null,{status:400});params[k]=v;}
  const signature=req.headers.get('x-twilio-signature')||'';
  if(!twilio.validateRequest(config.token,signature,config.webhook,params)||params.AccountSid!==config.account||usSmsPhone(params.To)!==config.from)return new Response(null,{status:403});
  const from=usSmsPhone(params.From),id=params.MessageSid,body=params.Body?.trim();
  if(!from||!smsSid.test(id||'')||!body||body.length>4000)return ok();
  const db=admin();
  if(smsOptOut(body,params.OptOutType)){
   const {error}=await db.from('customer_sms_opt_outs').upsert({organization_id:config.org,phone:from},{onConflict:'organization_id,phone',ignoreDuplicates:true});
   if(error)return new Response(null,{status:503});
  }
  if(!config.live&&!config.allowlist.includes(from))return ok();
  const {data:customer,error:matching}=await db.rpc('hq_sms_customer_match',{org:config.org,digits:from.slice(2)});
  if(matching)return new Response(null,{status:503});
  if(!customer)return ok();
  const {error}=await db.from('customer_messages').insert({organization_id:config.org,client_id:customer,kind:'inbound',body,provider_message_id:id,actor_id:null});
  return error&&error.code!=='23505'?new Response(null,{status:503}):ok();
 }catch{return new Response(null,{status:503});}
}
