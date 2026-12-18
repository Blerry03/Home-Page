export const jobFileKinds=['before','during','after','document'] as const;
export type JobFileKind=typeof jobFileKinds[number];
export const jobFileTypes=['image/jpeg','image/png','image/webp','application/pdf'] as const;
export const maxJobFileBytes=10*1024*1024;
export type JobFile={id:string;organization_id:string;job_id:string;kind:JobFileKind;name:string;mime_type:string;size_bytes:number;caption:string;created_at:string;state:'pending'|'ready'|'archived'};
export function jobFilePath(file:Pick<JobFile,'id'|'organization_id'|'job_id'>){return [file.organization_id,file.job_id,file.id].join('/')}
export function jobFileError(file:Pick<File,'name'|'type'|'size'>,kind:JobFileKind){
 if(!jobFileTypes.some(t=>t===file.type)||(!file.type.startsWith('image/')&&kind!=='document'))return 'Choose a JPEG, PNG, or WebP photo, or a PDF under Documents.';
 if(!file.size||file.size>maxJobFileBytes)return 'Files must be larger than zero and no more than 10 MB.';
 if(!file.name.trim()||file.name.length>240)return 'Choose a file with a shorter filename.';
 return '';
}
type DemoFile=JobFile & {blob:Blob};
async function demoDb(){
 return new Promise<IDBDatabase>((resolve,reject)=>{const request=indexedDB.open('jtg-hq-job-files-v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('files',{keyPath:'id'}).createIndex('job',['organization_id','job_id']);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});
}
export async function demoJobFiles(org:string,job:string):Promise<DemoFile[]>{
 const db=await demoDb();
 try{return await new Promise((resolve,reject)=>{const request=db.transaction('files').objectStore('files').index('job').getAll([org,job]);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}finally{db.close()}
}
export async function putDemoJobFile(file:DemoFile){
 const db=await demoDb();
 try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').put(file);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Could not save file'))})}finally{db.close()}
}
