export const propertyPhotoBucket='hq-property-photos';
export const propertyPhotoTypes=['image/jpeg','image/png','image/webp'] as const;
export type PropertyPhotoMime=typeof propertyPhotoTypes[number];
export const maxPropertyPhotoBytes=10*1024*1024;
export const maxInvoicePhotos=8;
export const maxInvoicePhotoBytes=8*1024*1024;
export type PropertyPhoto={id:string;organization_id:string;property_id:string;name:string;mime_type:PropertyPhotoMime;size_bytes:number;caption:string;created_at:string;state:'pending'|'ready'|'archived'};
export type DemoPropertyPhoto=PropertyPhoto&{blob:Blob};
export const propertyPhotoPath=(p:Pick<PropertyPhoto,'organization_id'|'property_id'|'id'>)=>[p.organization_id,p.property_id,p.id].join('/');
export function isPropertyPhotoMime(mime:unknown):mime is PropertyPhotoMime{return propertyPhotoTypes.some(t=>mime===t)}
export function propertyPhotoError(file:Pick<File,'name'|'type'|'size'>){
 if(!isPropertyPhotoMime(file.type))return 'Choose a JPEG, PNG or WebP photo.';
 if(!file.size||file.size>maxPropertyPhotoBytes)return 'Each photo must be larger than zero and no more than 10 MB.';
 if(!file.name.trim()||file.name.length>240||/[\r\n\0]/.test(file.name))return 'Choose a photo with a shorter, valid filename.';
 return '';
}
export function propertyPhotoSignature(bytes:Uint8Array,mime:string){
 if(mime==='image/jpeg')return bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(mime==='image/png')return bytes.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
 if(mime==='image/webp')return bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
 return false;
}
export function validateInvoicePhotoSelection(rows:Pick<PropertyPhoto,'id'|'size_bytes'|'state'>[],selectedIds:string[]){
 if(new Set(selectedIds).size!==selectedIds.length||selectedIds.length>maxInvoicePhotos)return 'Choose up to 8 different photos.';
 let size=0;
 for(const id of selectedIds){const row=rows.find(p=>p.id===id&&p.state==='ready');if(!row)return 'A selected photo is no longer available for this property.';if(!Number.isInteger(row.size_bytes)||row.size_bytes<=0||row.size_bytes>maxPropertyPhotoBytes)return 'A selected photo has an invalid file size.';size+=row.size_bytes;}
 if(size>maxInvoicePhotoBytes)return 'Selected photos must total 8 MB or less. Choose fewer or smaller photos.';
 return '';
}
function dbOpen(){
 return new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open('jtg-hq-property-photos-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('photos',{keyPath:'id'}).createIndex('property',['organization_id','property_id']);
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
export async function demoPropertyPhotos(org:string,property:string):Promise<DemoPropertyPhoto[]>{
 const db=await dbOpen();
 try{return await new Promise((resolve,reject)=>{const req=db.transaction('photos').objectStore('photos').index('property').getAll([org,property]);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}finally{db.close()}
}
export async function putDemoPropertyPhoto(row:DemoPropertyPhoto){
 const db=await dbOpen();
 try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction('photos','readwrite');tx.objectStore('photos').put(row);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Could not save photo'))})}finally{db.close()}
}
