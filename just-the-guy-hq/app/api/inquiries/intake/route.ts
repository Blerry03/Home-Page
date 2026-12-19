import {admin} from '../../../../lib/google-server';
import {mapRelayPayload,readInquiryJson,validRelaySignature} from '../../../../lib/website-inquiry-server';
export const runtime='nodejs';
export async function POST(request:Request){
 const org=process.env.HQ_WEBSITE_INTAKE_ORG_ID||'',secret=process.env.HQ_WEBSITE_INTAKE_HMAC_SECRET||'';
 if(process.env.HQ_WEBSITE_INTAKE_ENABLED!=='true'||!/^[0-9a-f-]{36}$/i.test(org)||secret.length<32)return Response.json({error:'Website intake is not configured.'},{status:503,headers:{'Cache-Control':'no-store'}});
 try{
  const {body,data}=await readInquiryJson(request);
  if(!validRelaySignature(body,request.headers.get('x-hq-timestamp')||'',request.headers.get('x-hq-signature')||'',secret))return Response.json({error:'Unauthorized.'},{status:401});
  const mapped=mapRelayPayload(data),c=mapped.contact;
  const {error}=await admin().rpc('hq_ingest_complete_website_inquiry',{org,source:mapped.source,external_id:mapped.externalId,first_name:c.firstName,last_name:c.lastName,email:c.email||null,phone:c.phone||null,service_address:c.serviceAddress,message:c.message,submitted_at:c.submittedAt});
  // Do not echo customer data or server errors to the provider.
  if(error)return Response.json({error:'Intake temporarily unavailable.'},{status:503});
  return Response.json({accepted:true},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'Invalid submission.'},{status:400});}
}
