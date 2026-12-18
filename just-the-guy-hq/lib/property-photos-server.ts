import type {SupabaseClient} from '@supabase/supabase-js';
import {propertyPhotoBucket,propertyPhotoPath,propertyPhotoSignature,isPropertyPhotoMime,validateInvoicePhotoSelection,maxInvoicePhotos,maxInvoicePhotoBytes,type PropertyPhoto} from './property-photos.ts';
const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
export type PropertyPhotoAttachment={filename:string;mimeType:string;bytes:Buffer};
// This function must only be called after authenticating the organization and loading
// the invoice's saved property ID. The service role bypasses RLS, so scope all reads.
export async function loadPropertyPhotoAttachments(db:SupabaseClient,organizationId:string,propertyId:string|null,photoIds:unknown):Promise<PropertyPhotoAttachment[]>{
 if(photoIds===undefined||(Array.isArray(photoIds)&&photoIds.length===0))return [];
 if(!Array.isArray(photoIds)||photoIds.length>maxInvoicePhotos||photoIds.some(id=>typeof id!=='string'||!uuid.test(id))||new Set(photoIds).size!==photoIds.length)throw Error('Choose up to 8 valid property photos.');
 if(!uuid.test(organizationId)||!propertyId||!uuid.test(propertyId))throw Error('Save a property address before attaching photos.');
 const {data,error}=await db.from('property_photos').select('id,organization_id,property_id,name,mime_type,size_bytes,state').eq('organization_id',organizationId).eq('property_id',propertyId).eq('state','ready').in('id',photoIds);
 if(error)throw Error(error.code==='PGRST205'?'The private property-photo upgrade is not installed on this workspace.':'The selected photos could not be verified.');
 const rows=(data||[]) as PropertyPhoto[];
 if(rows.some(p=>p.organization_id!==organizationId||p.property_id!==propertyId||!isPropertyPhotoMime(p.mime_type)))throw Error('One or more selected photos do not belong to this property or are invalid.');
 const invalid=validateInvoicePhotoSelection(rows,photoIds);if(invalid)throw Error(invalid);
 const result:PropertyPhotoAttachment[]=[];let total=0;
 for(const id of photoIds){
  const row=rows.find(p=>p.id===id)!;
  const {data,error}=await db.storage.from(propertyPhotoBucket).download(propertyPhotoPath(row));
  if(error||!data)throw Error('A selected photo is no longer available. Refresh the invoice before sending.');
  if(data.size!==row.size_bytes||data.size+total>maxInvoicePhotoBytes)throw Error('A selected photo changed or exceeds the attachment limit.');
  const bytes=Buffer.from(await data.arrayBuffer());
  if(!propertyPhotoSignature(bytes,row.mime_type))throw Error('A selected photo does not match its file type.');
  const ext=row.mime_type==='image/jpeg'?'jpg':row.mime_type==='image/png'?'png':'webp';
  const basename=row.name.replace(/\.[^.]*$/,'').replace(/[^a-zA-Z0-9_-]/g,'-').replace(/-{2,}/g,'-').slice(0,90)||'Property-photo';
  result.push({filename:basename+'-'+(result.length+1)+'.'+ext,mimeType:row.mime_type,bytes});
  total+=bytes.length;
 }
 return result;
}
