import {test} from 'node:test';
import assert from 'node:assert/strict';
import {propertyPhotoError,propertyPhotoPath,propertyPhotoSignature,validateInvoicePhotoSelection,maxPropertyPhotoBytes,maxInvoicePhotoBytes} from '../lib/property-photos.ts';
import {loadPropertyPhotoAttachments} from '../lib/property-photos-server.ts';
const organization='11111111-1111-4111-8111-111111111111',property='22222222-2222-4222-8222-222222222222',photo='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444';
const png=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
const row={id:photo,organization_id:organization,property_id:property,name:'danger"\r\n.jpg',mime_type:'image/png',size_bytes:png.length,state:'ready' as const};
test('property upload accepts supported images only, bounded sizes and actual file signatures',()=>{
 assert.equal(propertyPhotoError({name:'fixture.png',type:'image/png',size:12}),'');
 assert.match(propertyPhotoError({name:'fixture.svg',type:'image/svg+xml',size:12}),/JPEG/);
 assert.match(propertyPhotoError({name:'fixture.png',type:'image/png',size:maxPropertyPhotoBytes+1}),/10 MB/);
 assert.match(propertyPhotoError({name:'a\n.png',type:'image/png',size:12}),/filename/);
 assert.equal(propertyPhotoSignature(png,'image/png'),true);
 assert.equal(propertyPhotoSignature(png,'image/jpeg'),false);
 assert.equal(propertyPhotoPath(row),[organization,property,photo].join('/'));
});
test('invoice photos must be selected ready photos, bounded by total and not repeated',()=>{
 assert.equal(validateInvoicePhotoSelection([row],[]),'');
 assert.equal(validateInvoicePhotoSelection([row],[photo]),'');
 assert.match(validateInvoicePhotoSelection([row],[photo,photo]),/different/);
 assert.match(validateInvoicePhotoSelection([row],[other]),/no longer/);
 assert.match(validateInvoicePhotoSelection([{...row,state:'archived'}],[photo]),/no longer/);
 assert.match(validateInvoicePhotoSelection([{...row,size_bytes:maxInvoicePhotoBytes+1}],[photo]),/8 MB/);
});
function fake(rows= [row],blob=new Blob([png],{type:'image/png'})){
 const calls:unknown[][]=[];
 const query={select(...a:unknown[]){calls.push(['select',...a]);return query},eq(...a:unknown[]){calls.push(['eq',...a]);return query},in(...a:unknown[]){calls.push(['in',...a]);return Promise.resolve({data:rows,error:null})}};
 const db={from(table:string){calls.push(['from',table]);return query},storage:{from(bucket:string){calls.push(['bucket',bucket]);return {download(path:string){calls.push(['download',path]);return Promise.resolve({data:blob,error:null})}}}}};
 return {db:db as unknown as Parameters<typeof loadPropertyPhotoAttachments>[0],calls};
}
test('server fetches only selected ready property images; sanitizes MIME filename',async()=>{
 const {db,calls}=fake();
 assert.deepEqual(await loadPropertyPhotoAttachments(db,organization,property,[]),[]);
 assert.deepEqual(calls,[]);
 const [attachment]=await loadPropertyPhotoAttachments(db,organization,property,[photo]);
 assert.equal(attachment.mimeType,'image/png');
 assert.match(attachment.filename,/^[\w-]+\.png$/);
 assert.deepEqual(attachment.bytes,png);
 assert.deepEqual(calls.filter(c=>c[0]==='eq'),[['eq','organization_id',organization],['eq','property_id',property],['eq','state','ready']]);
 assert.deepEqual(calls.find(c=>c[0]==='download'),['download',propertyPhotoPath(row)]);
});
test('server rejects forged IDs, wrong property/org, missing row, stale state, altered file or fake MIME',async()=>{
 for (const ids of ['wrong',[photo,photo],['not-uuid']])await assert.rejects(loadPropertyPhotoAttachments(fake().db,organization,property,ids),/valid property photos/);
 await assert.rejects(loadPropertyPhotoAttachments(fake().db,organization,null,[photo]),/Save a property/);
 await assert.rejects(loadPropertyPhotoAttachments(fake([{...row,property_id:other}]).db,organization,property,[photo]),/do not belong/);
 await assert.rejects(loadPropertyPhotoAttachments(fake([{...row,organization_id:other}]).db,organization,property,[photo]),/do not belong/);
 await assert.rejects(loadPropertyPhotoAttachments(fake([]).db,organization,property,[photo]),/no longer/);
 await assert.rejects(loadPropertyPhotoAttachments(fake([{...row,state:'archived' as never}]).db,organization,property,[photo]),/no longer/);
 await assert.rejects(loadPropertyPhotoAttachments(fake([row],new Blob(['fake'])).db,organization,property,[photo]),/changed/);
 await assert.rejects(loadPropertyPhotoAttachments(fake([row],new Blob([new Uint8Array(png.length)])).db,organization,property,[photo]),/does not match/);
});
