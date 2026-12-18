import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const root=new URL('../supabase/',import.meta.url);
try {
await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon,service_role; grant execute on function auth.uid() to authenticated,anon,service_role;
grant usage on schema public to authenticated,anon,service_role;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated,anon;
grant select,insert,update,delete on storage.objects to authenticated;`);
for(const name of ['schema.sql','upgrade-v0.5.sql','upgrade-v0.6.sql','upgrade-v0.7.sql','upgrade-v0.8.sql','upgrade-phase1-shared-admin.sql','upgrade-phase1-authenticated-grants.sql','upgrade-billing-foundation-v1.sql','upgrade-billing-conversion-v2.sql','upgrade-job-conversion-v3.sql','upgrade-job-checklists-v4.sql','upgrade-job-files-v5.sql','upgrade-property-photos-v6.sql','upgrade-signing-v7.sql']){
 await db.exec(fs.readFileSync(new URL(name,root),'utf8').replace('create extension if not exists pgcrypto;',''));
}
const ids={owner:'11111111-1111-4111-8111-111111111111',other:'22222222-2222-4222-8222-222222222222',staff:'33333333-3333-4333-8333-333333333333',org:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',otherorg:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',client:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',property:'dddddddd-dddd-4ddd-8ddd-dddddddddddd'};
await db.query("insert into auth.users values($1),($2),($3)",[ids.owner,ids.other,ids.staff]);
await db.query("insert into organizations(id,name,owner_id) values($1,'Synthetic Contractor',$2),($3,'Separate Workspace',$4)",[ids.org,ids.owner,ids.otherorg,ids.other]);
await db.query("insert into hq_admin_memberships values($1,$2)",[ids.org,ids.staff]);
await db.query("insert into clients(id,organization_id,name,notes) values($1,$2,'Fictional Homeowner','PRIVATE CLIENT NOTE')",[ids.client,ids.org]);
await db.query("insert into properties(id,organization_id,client_id,label,address_line1,city,postal_code,notes) values($1,$2,$3,'Main','123 Test St','Owosso','48867','PRIVATE PROPERTY NOTE')",[ids.property,ids.org,ids.client]);
async function role(which,uid=''){
 await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role '+which);
}
await role('authenticated',ids.owner);
async function draft(kind='estimate'){
 const h={kind,client_id:ids.client,property_id:ids.property,recipient_email:'Example.Signer@example.invalid',title:'Gutter scope',contract_terms:'Visible scope terms',notes:'PRIVATE DOCUMENT NOTE',issue_date:'2026-12-17',due_date:'2099-01-17'};
 const lines=[{item_name:'Test gutter',description:'Install 5-inch gutter',quantity:50,unit:'ft',unit_price:12,tax_rate:6,discount_type:'amount',discount_value:100,cost_snapshot:200,measurement_snapshot:{internal_cost:200}}];
 const {rows}=await db.query("select hq_create_billing_draft($1,$2::jsonb,$3::jsonb) id",[ids.org,JSON.stringify(h),JSON.stringify(lines)]); return rows[0].id;
}
// Prepare an old ordinary packet BEFORE applying v8. Its exact v7 snapshot stays valid.
const legacyEstimate=await draft();
const {rows:[legacyId]}=await db.query("select hq_prepare_signing_packet($1,$2,$3) id",[ids.org,legacyEstimate,'Synthetic pre-v8 contract']);
const {rows:[legacy]}=await db.query("select * from signing_packets where id=$1",[legacyId.id]);
await db.exec('reset role');
await db.exec(fs.readFileSync(new URL('upgrade-special-order-v8.sql',root),'utf8'));
await role('authenticated',ids.owner);
const ordinary=await draft();
const estimate=await draft();
const invoice=await draft('invoice');
assert.equal((await db.query("select special_order from documents where id=$1",[ordinary])).rows[0].special_order,false);
await assert.rejects(db.query("select hq_save_special_order($1,$2,true,$3,$4)",[ids.org,estimate,' ',null]),/Describe the project-specific/);
await assert.rejects(db.query("select hq_save_special_order($1,$2,true,$3,$4)",[ids.org,estimate,'Custom dark bronze gutters',-1]),/nonnegative maximum/);
await assert.rejects(db.query("select hq_save_special_order($1,$2,true,$3,$4)",[ids.org,estimate,'Custom dark bronze gutters',1.001]),/two decimal places/);
await assert.rejects(db.query("select hq_save_special_order($1,$2,true,$3,$4)",[ids.org,invoice,'Custom material',null]),/active estimate/);
// Atomic new draft RPC rolls back failed custom-material validation.
const h={kind:'estimate',client_id:ids.client,property_id:ids.property,recipient_email:'Example.Signer@example.invalid',title:'Atomic special order',contract_terms:'Visible scope terms',issue_date:'2026-12-17',due_date:'2099-01-17'};
const lines=[{item_name:'Fictional gutters',description:'Fabricate custom gutter',quantity:20,unit:'ft',unit_price:10,tax_rate:0,discount_type:'amount',discount_value:0}];
const before=(await db.query("select count(*)::int count from documents")).rows[0].count;
await assert.rejects(db.query("select hq_create_billing_draft_with_special_order($1,$2::jsonb,$3::jsonb,true,$4,$5)",[ids.org,JSON.stringify(h),JSON.stringify(lines),'',null]),/Describe the project-specific/);
assert.equal((await db.query("select count(*)::int count from documents")).rows[0].count,before);
const {rows:[atomic]}=await db.query("select hq_create_billing_draft_with_special_order($1,$2::jsonb,$3::jsonb,true,$4,$5) id",[ids.org,JSON.stringify(h),JSON.stringify(lines),'Custom copper profile',350]);
assert.deepEqual((await db.query("select special_order,special_order_details,special_order_max_amount from documents where id=$1",[atomic.id])).rows[0],{special_order:true,special_order_details:'Custom copper profile',special_order_max_amount:'350.00'});
await db.query("select hq_save_special_order($1,$2,true,$3,$4)",[ids.org,estimate,' Custom bronze gutters and guards ',250]);
const fields=(await db.query("select special_order,special_order_details,special_order_max_amount from documents where id=$1",[estimate])).rows[0];
assert.deepEqual(fields,{special_order:true,special_order_details:'Custom bronze gutters and guards',special_order_max_amount:'250.00'});
async function prepare(id,contract='Reviewed fictional contract'){
 const {rows}=await db.query("select hq_prepare_signing_packet($1,$2,$3) id",[ids.org,id,contract]);
 return (await db.query("select * from signing_packets where id=$1",[rows[0].id])).rows[0];
}
const normalPacket=await prepare(ordinary);
assert.equal(normalPacket.special_order_snapshot,null);assert.equal(normalPacket.special_order_hash,null);
assert.equal(normalPacket.scope_snapshot.special_order,undefined);assert.equal(normalPacket.contract_snapshot.special_order_hash,undefined);
const special=await prepare(estimate);
assert(special.special_order_hash);assert.equal(special.scope_snapshot.schema_version,2);
assert.deepEqual(special.scope_snapshot.special_order,{details:'Custom bronze gutters and guards',maximum_amount:250});
assert.equal(special.special_order_snapshot.scope_hash,special.scope_hash);
assert.equal(special.contract_snapshot.special_order_hash,special.special_order_hash);
assert.deepEqual(special.special_order_snapshot.special_order,special.scope_snapshot.special_order);
assert(special.special_order_snapshot.acknowledgment_text.includes('No statutory cancellation right is waived'));
assert(special.special_order_snapshot.acknowledgment_text.includes('returns, resale, reuse, or scrap'));
assert(special.special_order_snapshot.acknowledgment_text.includes('no automatic forfeiture'));
assert.notEqual(special.special_order_hash,special.scope_hash);assert.notEqual(special.special_order_hash,special.contract_hash);
await assert.rejects(db.query("update signing_packets set special_order_hash=null where id=$1",[special.id]),/permission denied/);
await role('authenticated',ids.other);
await assert.rejects(db.query("select hq_save_special_order($1,$2,true,$3,$4)",[ids.org,estimate,'Other workspace',null]),/Not authorized/);
assert.equal((await db.query("select * from signing_packets")).rows.length,0);
assert.equal((await db.query("select * from signing_audit_events")).rows.length,0);
await role('service_role');
let verification=0;
async function record(p,kind,overrides={}){
 const snapshot=kind==='scope'?p.scope_snapshot:kind==='special_order'?p.special_order_snapshot:p.contract_snapshot;
 const hash=kind==='scope'?p.scope_hash:kind==='special_order'?p.special_order_hash:p.contract_hash;
 const params=[p.id,kind,hash,'Fictional Signer',p.recipient_email,true,snapshot?.consent_text??'none','special-test-verify-'+(++verification)];
 for(const [k,v] of Object.entries(overrides))params[Number(k)]=v;
 return (await db.query("select hq_record_signing_event($1,$2,$3,$4,$5,$6,$7,$8) id",params)).rows[0].id;
}
// Backward compatibility: the original v7 packet is signable without any new step.
await record(legacy,'scope');
await record(legacy,'contract');
await record(normalPacket,'scope');
await assert.rejects(record(normalPacket,'special_order'),/No special-order material acknowledgment/);
await record(normalPacket,'contract');
await assert.rejects(record(special,'special_order'),/scope must be accepted/);
await assert.rejects(record(special,'contract'),/scope must be accepted/);
await record(special,'scope');
await assert.rejects(record(special,'contract'),/special-order material acknowledgment must be signed/);
await assert.rejects(record(special,'special_order',{2:special.scope_hash}),/snapshot hash/);
await assert.rejects(record(special,'special_order',{6:special.contract_snapshot.consent_text}),/consent language/);
await assert.rejects(record(special,'special_order',{5:false}),/affirmative consent/);
await assert.rejects(record(special,'special_order',{3:'Other Signer'}),/match the separately recorded scope signer/);
await assert.rejects(record(special,'special_order',{4:'other@example.invalid'}),/recipient does not match/);
const specialSigned=await record(special,'special_order');
await assert.rejects(record(special,'special_order'),/already been recorded/);
await record(special,'contract');
const signed=(await db.query("select kind,snapshot_hash,consent_text from signing_events where packet_id=$1 order by signed_at",[special.id])).rows;
assert.deepEqual(signed.map(e=>e.kind),['scope','special_order','contract']);
assert.deepEqual(signed.map(e=>e.snapshot_hash),[special.scope_hash,special.special_order_hash,special.contract_hash]);
const proofs=(await db.query("select action,special_order_hash from signing_audit_events where packet_id=$1 order by occurred_at",[special.id])).rows;
assert.deepEqual(proofs.map(e=>e.action),['packet_prepared','scope_signed','special_order_signed','contract_signed']);
assert(proofs.every(e=>e.special_order_hash===special.special_order_hash));
await assert.rejects(db.query("delete from signing_events where id=$1",[specialSigned]),/permission denied/);
await db.exec('reset role');
await assert.rejects(db.query("update signing_events set signer_name='Tampered' where id=$1",[specialSigned]),/append-only/);
assert.equal((await db.query("select status from documents where id=$1",[estimate])).rows[0].status,'draft');
// Changing details invalidates any old snapshot; never silently lose material disclosure.
await role('authenticated',ids.owner);
const stale=await prepare(estimate,'Fictional updated contract');
await db.query("select hq_save_special_order($1,$2,true,$3,$4)",[ids.org,estimate,'New custom gutter specification',null]);
await role('service_role');
await assert.rejects(record(stale,'scope'),/estimate changed/);
await role('authenticated',ids.owner);
await db.query("select hq_save_special_order($1,$2,false,$3,$4)",[ids.org,estimate,'stale details',500]);
assert.deepEqual((await db.query("select special_order,special_order_details,special_order_max_amount from documents where id=$1",[estimate])).rows[0],{special_order:false,special_order_details:null,special_order_max_amount:null});
await db.query("update documents set status='sent' where id=$1",[estimate]);
await assert.rejects(db.query("select hq_save_special_order($1,$2,true,$3,$4)",[ids.org,estimate,'Changed after send',null]),/draft estimate/);
await assert.rejects(db.query("update documents set special_order=true,special_order_details='Changed after send' where id=$1",[estimate]),/issued estimates|Issued document details are locked/);
await role('authenticated',ids.other);
assert.equal((await db.query("select * from signing_events")).rows.length,0);
await role('anon');
await assert.rejects(db.query("select hq_save_special_order($1,$2,true,$3,$4)",[ids.org,estimate,'Anon',null]),/permission denied/);
console.log('PASS: v8 staged special-order details and maximum, atomic draft rollback, immutable separate snapshot and signature, old/ordinary flow compatibility, conditional contract gate, verified recipient/consent/hash proof, issued lock, stale estimate and tenant isolation; synthetic local database only.');
await db.exec('reset role');
await db.exec(fs.readFileSync(new URL('upgrade-document-display-v9.sql',root),'utf8'));
await role('authenticated',ids.owner);
const hidden=await draft();
assert.equal((await db.query("select show_measurements from documents where id=$1",[hidden])).rows[0].show_measurements,false);
const hiddenPacket=await prepare(hidden);
assert.equal(hiddenPacket.scope_snapshot.show_measurements,false);
assert.equal(hiddenPacket.scope_snapshot.items[0].quantity,undefined);
assert.equal(hiddenPacket.scope_snapshot.items[0].unit_price,undefined);
assert.equal(hiddenPacket.scope_snapshot.items[0].amount,530);
assert.equal(Number((await db.query("select quantity from document_items where document_id=$1",[hidden])).rows[0].quantity),50);
await db.query("update documents set show_measurements=true where id=$1",[hidden]);
const visiblePacket=await prepare(hidden);
assert.equal(Number(visiblePacket.scope_snapshot.items[0].quantity),50);
assert.notEqual(visiblePacket.scope_hash,hiddenPacket.scope_hash);
await db.query("update documents set status='sent',title='Display conversion example' where id=$1",[hidden]);
await db.query("update documents set status='approved' where id=$1",[hidden]);
const {rows:[converted]}=await db.query("select hq_invoice_from_estimate($1,$2) id",[ids.org,hidden]);
assert.equal((await db.query("select show_measurements from documents where id=$1",[converted.id])).rows[0].show_measurements,true);
const {rows:[detailed]}=await db.query("select hq_create_billing_draft_with_display($1,$2::jsonb,$3::jsonb,true,false,null,null) id",[ids.org,JSON.stringify({...h,kind:'invoice',title:'Detailed invoice'}),JSON.stringify(lines)]);
assert.equal((await db.query("select show_measurements from documents where id=$1",[detailed.id])).rows[0].show_measurements,true);
await db.query("update documents set status='sent' where id=$1",[detailed.id]);
await assert.rejects(db.query("update documents set show_measurements=false where id=$1",[detailed.id]),/locked/);
assert.equal((await db.query("select show_measurements from documents where id=$1",[legacyEstimate])).rows[0].show_measurements,true);
console.log('PASS: v9 hidden customer scope, preserved internal quantities, changed signature hash, atomic invoice display and issued lock.');
} finally {await db.close()}
