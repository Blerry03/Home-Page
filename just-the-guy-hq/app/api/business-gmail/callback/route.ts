import { NextRequest,NextResponse } from 'next/server';
import { admin,decrypt,encrypt } from '../../../../lib/google-server';
import { checkedFlow,gmailCookie,gmailCallbackPath,senderEmail } from '../../../../lib/business-gmail-oauth';
import { completeAuthorization,gmailSettings } from '../../../../lib/business-gmail-server';
export const runtime='nodejs';
export async function GET(req:NextRequest){
 const settings=gmailSettings();
 if(!settings||req.nextUrl.origin!==settings.base)return new NextResponse('Business Gmail is not configured here.',{status:503,headers:{'Cache-Control':'no-store'}});
 let result='failed';
 try{
  const cookie=req.cookies.get(gmailCookie)?.value;
  if(!cookie)throw new Error('No pending authorization');
  const flow=checkedFlow(decrypt(cookie),req.nextUrl.searchParams.get('state'));
  const code=req.nextUrl.searchParams.get('code');
  if(req.nextUrl.searchParams.has('error'))result='cancelled';
  else if(code){
   const db=admin();
   const {data:owner,error:ownerError}=await db.from('organizations').select('id').eq('id',flow.orgId).eq('owner_id',flow.userId).maybeSingle();
   if(ownerError||!owner)throw new Error('HQ workspace no longer available');
   const refreshToken=await completeAuthorization(code,flow.verifier);
   const {error}=await db.from('hq_business_gmail_connections').upsert({
    organization_id:flow.orgId,connected_by:flow.userId,sender_email:senderEmail,refresh_token_ciphertext:encrypt(refreshToken),
    connected_at:new Date().toISOString()
   },{onConflict:'organization_id'});
   if(!error)result='connected';
  }
 }catch{/* Never put identity, Google errors, or credential material in redirects. */}
 const target=new URL('/',settings.base);
 target.searchParams.set('business_gmail',result);
 const response=NextResponse.redirect(target,{status:303,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
 response.cookies.set(gmailCookie,'',{path:gmailCallbackPath,httpOnly:true,secure:true,sameSite:'lax',maxAge:0});
 return response;
}
