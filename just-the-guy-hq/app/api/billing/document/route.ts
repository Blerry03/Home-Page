import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import {admin,verifyDocumentShareToken} from '../../../../lib/google-server';
import {loadBillingDocument,makeBillingPdf} from '../../../../lib/billing-pdf-server';

const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

async function readDocument(request:Request){
 const url=new URL(request.url);const id=url.searchParams.get('id')||'';
 const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
 const shared=Boolean(url.searchParams.get('share')&&verifyDocumentShareToken(url.searchParams.get('share')||'',id));
 if(!uuid.test(id)||(!token&&!shared))return null;
 let db:SupabaseClient;
 if(shared)db=admin();
 else {
  const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!token||!supabaseUrl||!key)return null;
  db=createClient(supabaseUrl,key,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
 }
 const data=await loadBillingDocument(db,id);
 return data&&(!shared||['sent','approved','declined','paid'].includes(data.doc.status))?{...data,shared}:null;
}

export async function GET(request:Request){
 try{
  const data=await readDocument(request);
  if(!data)return Response.json({error:'Document not available.'},{status:404});
  const pdf=await makeBillingPdf(data);
  return new Response(new Uint8Array(pdf.bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':(data.shared?'inline':'attachment')+'; filename="'+pdf.filename+'"','Cache-Control':'private, no-store'}});
 }catch{return Response.json({error:'Unable to create the PDF.'},{status:500});}
}

