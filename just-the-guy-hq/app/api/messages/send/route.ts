import {smsActor,smsConfig,smallRequestBody} from '../../../../lib/customer-sms-server';
import {manualSmsBody,smsSid,smsUuid,usSmsPhone} from '../../../../lib/customer-sms';
export const runtime='nodejs';
const response=(data:object,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const error=(message:string,status:number)=>response({error:message},status);
export async function GET(req:Request){
 try{const config=smsConfig();if(!config||!await smsActor(req,config.org))return response({enabled:false});return response({enabled:true,organizationId:config.org,testOnly:!config.live});}
 catch{return response({enabled:false});}
}
export async function POST(req:Request){
 const config=smsConfig();if(!config)return error('Texting is not connected.',503);
 try{
  const actor=await smsActor(req,config.org);if(!actor)return error('Sign in to the texting workspace.',403);
  const {db,user}=actor;
  const input=JSON.parse(await smallRequestBody(req,8192));
  const body=manualSmsBody(input?.body);
  if(!body||!smsUuid.test(input?.clientId)||!smsUuid.test(input?.requestId)||input?.recipientConsent!==true||input?.organizationId!==config.org)return error('A customer, message, and confirmed texting permission are required.',400);
  const {data:client,error:missing}=await db.from('clients').select('phone').eq('id',input.clientId).eq('organization_id',config.org).maybeSingle();
  const recipient=usSmsPhone(client?.phone);
  if(missing||!recipient||usSmsPhone(input.expectedPhone)!==recipient)return error('The customer’s saved phone changed or is not a valid US number. Refresh and review it.',409);
  if(!config.live&&!config.allowlist.includes(recipient))return error('This pilot only texts an approved test number.',403);
  const {data:matched,error:duplicateContact}=await db.rpc('hq_sms_customer_match',{org:config.org,digits:recipient.slice(2)});
  if(duplicateContact||matched!==input.clientId)return error('This phone number must belong to one customer in HQ before texting.',409);
  const {data:blocked,error:lookup}=await db.from('customer_sms_opt_outs').select('phone').eq('organization_id',config.org).eq('phone',recipient).maybeSingle();
  if(lookup||blocked)return error(blocked?'This number has opted out. No text was sent.':'Cannot verify texting permissions. No text was sent.',409);
  // Reserve the request before talking to Twilio. Never retry an uncertain provider handoff automatically.
  const {error:reserve}=await db.from('customer_sms_attempts').insert({organization_id:config.org,request_id:input.requestId,client_id:input.clientId,actor_id:user.id,recipient});
  if(reserve)return error(reserve.code==='23505'?'This send was already attempted. Check the conversation or provider log before sending again.':'Could not record the send attempt. No text was sent.',409);
  let upstream:Response;
  try{upstream=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+config.account+'/Messages.json',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(config.account+':'+config.token).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({From:config.from,To:recipient,Body:body}),signal:AbortSignal.timeout(12000)});}
  catch{return error('Text delivery is unconfirmed. Check the provider log before sending again.',502);}
  const provider=await upstream.json().catch(()=>null);
  if(provider?.code===21610){
   await db.from('customer_sms_opt_outs').upsert({organization_id:config.org,phone:recipient},{onConflict:'organization_id,phone',ignoreDuplicates:true});
   return error('This number has opted out. No text was sent.',409);
  }
  if(!upstream.ok||!smsSid.test(provider?.sid||''))return error('The texting provider did not confirm the request. Check its logs before retrying.',502);
  const {error:recordError}=await db.from('customer_messages').insert({organization_id:config.org,client_id:input.clientId,actor_id:user.id,kind:'outbound',body,provider_message_id:provider.sid});
  return response({accepted:true,recorded:!recordError});
 }catch{return error('Could not complete texting. Check the conversation before sending again.',400);}
}
