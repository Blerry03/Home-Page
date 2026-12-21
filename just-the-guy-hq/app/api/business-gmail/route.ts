import { NextRequest,NextResponse } from 'next/server';
import { HqAuthFailure } from '../../../lib/hq-auth-failure';
import { authenticate,encrypt } from '../../../lib/google-server';
import { gmailPreviewOrigin,gmailSettings,gmailSetupChecks } from '../../../lib/business-gmail-server';
import { freshFlow,gmailCallbackPath,gmailConsentUrl,gmailCookie,gmailFlowSeconds } from '../../../lib/business-gmail-oauth';
export const runtime='nodejs';
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:NextRequest){
 const settings=gmailSettings();
 if(!settings||req.nextUrl.origin!==settings.base)return json({configured:false,connected:false,...(req.nextUrl.origin===gmailPreviewOrigin?{checks:gmailSetupChecks()}: {})});
 try{
  const {db,orgId}=await authenticate(req);
  const {data,error}=await db.from('hq_business_gmail_connections').select('organization_id').eq('organization_id',orgId).maybeSingle();
  return error?json({configured:true,connected:false,error:'Business Gmail storage is unavailable.'},503):json({configured:true,connected:Boolean(data)});
 }catch(e){return e instanceof HqAuthFailure?json({error:e.message},e.status):json({error:'HQ email setup is temporarily unavailable.'},503);}
}
export async function POST(req:NextRequest){
 const settings=gmailSettings();
 if(!settings)return json({error:'Business Gmail setup is not enabled on this HQ preview yet.'},503);
 if(req.nextUrl.origin!==settings.base||req.headers.get('origin')!==settings.base)return json({error:'Open the approved HQ preview address to connect Gmail.'},403);
 try{
  const {db,user,orgId}=await authenticate(req);
  const {error}=await db.from('hq_business_gmail_connections').select('organization_id').eq('organization_id',orgId).maybeSingle();
  if(error)return json({error:'Business Gmail storage is unavailable.'},503);
  const flow=freshFlow(user.id,orgId);
  const response=json({url:gmailConsentUrl(settings.id,settings.base,flow)});
  response.cookies.set(gmailCookie,encrypt(JSON.stringify(flow)),{path:gmailCallbackPath,httpOnly:true,secure:true,sameSite:'lax',maxAge:gmailFlowSeconds});
  return response;
 }catch(e){return e instanceof HqAuthFailure?json({error:e.message},e.status):json({error:'HQ email setup is temporarily unavailable.'},503);}
}
