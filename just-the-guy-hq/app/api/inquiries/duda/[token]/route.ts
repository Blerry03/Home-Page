import {admin} from '../../../../../lib/google-server';
import {mapDudaPayload,readInquiryJson,validDudaToken} from '../../../../../lib/website-inquiry-server';
export const runtime='nodejs';
export async function POST(request:Request,context:{params:Promise<{token:string}>}){
 // Native Duda contact-form integration accepts only an endpoint URL; this
 // capability route is OFF unless explicitly configured. Prefer the HMAC relay.
 const org=process.env.HQ_WEBSITE_INTAKE_ORG_ID||'',key=process.env.HQ_DUDA_INTAKE_TOKEN||'',formTitle=process.env.HQ_DUDA_FORM_TITLE||'';
 if(process.env.HQ_WEBSITE_INTAKE_ENABLED!=='true'||process.env.HQ_DUDA_INTAKE_ENABLED!=='true'||!/^[0-9a-f-]{36}$/i.test(org)||!formTitle||!/^[A-Za-z0-9_-]{43,128}$/.test(key))return Response.json({error:'Not found.'},{status:404});
 const {token}=await context.params;
 if(!validDudaToken(token,key))return Response.json({error:'Not found.'},{status:404});
 try{
  const {data}=await readInquiryJson(request),mapped=mapDudaPayload(data,formTitle),c=mapped.contact;
  const {error}=await admin().rpc('hq_ingest_complete_website_inquiry',{org,source:mapped.source,external_id:mapped.externalId,first_name:c.firstName,last_name:c.lastName,email:c.email||null,phone:c.phone||null,service_address:c.serviceAddress,message:c.message,submitted_at:c.submittedAt});
  if(error)return Response.json({error:'Intake temporarily unavailable.'},{status:503});
  return Response.json({accepted:true},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'Invalid submission.'},{status:400});}
}
