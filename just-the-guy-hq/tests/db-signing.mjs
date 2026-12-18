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
const estimate=await draft();
const invoice=await draft('invoice');
await db.query('select hq_save_contract_draft($1,$2,$3)',[ids.org,estimate,'Reviewed fictional contract draft']);
assert.equal((await db.query('select contract_text from estimate_contract_drafts where estimate_id=$1',[estimate])).rows[0].contract_text,'Reviewed fictional contract draft');
await assert.rejects(db.query('select hq_prepare_signing_packet($1,$2,$3)',[ids.org,invoice,'Test contract']),/active estimate/);
await assert.rejects(db.query('select hq_prepare_signing_packet($1,$2,$3)',[ids.org,estimate,'   ']),/reviewed service contract/);
async function prepare(text){
 const {rows}=await db.query('select hq_prepare_signing_packet($1,$2,$3) id',[ids.org,estimate,text]);
 return (await db.query('select * from signing_packets where id=$1',[rows[0].id])).rows[0];
}
const first=await prepare('Fictional reviewed contract - v1');
assert.equal(first.version,1);assert.equal(first.recipient_email,'example.signer@example.invalid');
assert.equal(first.scope_snapshot.amount,530);assert.equal(first.scope_snapshot.subtotal,600);
assert.equal(first.scope_snapshot.discount,100);assert.equal(first.scope_snapshot.tax,30);
assert.equal(first.scope_snapshot.items[0].amount,530);
assert.equal(first.scope_snapshot.scope_terms,'Visible scope terms');assert.equal(first.scope_snapshot.property.address_line1,'123 Test St');
assert(!JSON.stringify(first.scope_snapshot).includes('PRIVATE'));
assert(!JSON.stringify(first.scope_snapshot).includes('internal_cost'));
assert.equal(first.contract_snapshot.scope_hash,first.scope_hash);assert.notEqual(first.contract_hash,first.scope_hash);
assert.equal(first.contract_snapshot.contract_text,'Fictional reviewed contract - v1');
assert.equal((await db.query('select action from signing_audit_events where packet_id=$1',[first.id])).rows[0].action,'packet_prepared');
assert.equal((await db.query('select status from documents where id=$1',[estimate])).rows[0].status,'draft');
assert.equal((await db.query('select * from signing_events where packet_id=$1',[first.id])).rows.length,0);
// Admin shares only read/prepare, not signature authority.
await assert.rejects(db.query('update signing_packets set version=9 where id=$1',[first.id]),/permission denied/);
await assert.rejects(db.query('select hq_record_signing_event($1,$2,$3,$4,$5,$6,$7,$8)',[first.id,'scope',first.scope_hash,'Fictional Signer',first.recipient_email,true,first.scope_snapshot.consent_text,'verification-0001']),/permission denied/);
await role('authenticated',ids.other);
assert.equal((await db.query('select * from signing_packets')).rows.length,0);
assert.equal((await db.query('select * from estimate_contract_drafts')).rows.length,0);
assert.equal((await db.query('select * from signing_audit_events')).rows.length,0);
await assert.rejects(db.query('select hq_prepare_signing_packet($1,$2,$3)',[ids.org,estimate,'Unrelated']),/Not authorized/);
await assert.rejects(db.query('select hq_save_contract_draft($1,$2,$3)',[ids.org,estimate,'Unrelated']),/Not authorized/);
await role('authenticated',ids.staff);
const second=await prepare('Fictional reviewed contract - v2');
assert.equal(second.version,2);assert.equal(second.created_by,ids.staff);
assert.notEqual(first.contract_hash,second.contract_hash);
assert.notEqual(first.scope_hash,second.scope_hash); // packet version is part of immutable payload.
assert.equal((await db.query('select * from signing_packets')).rows.length,2);
await role('anon');
await assert.rejects(db.query('select * from signing_packets'),/permission denied/);
await assert.rejects(db.query('select hq_prepare_signing_packet($1,$2,$3)',[ids.org,estimate,'Unauthenticated']),/permission denied/);
await role('service_role');
async function record(p,kind,overrides={}){
 const scope=kind==='scope';
 const params=[p.id,kind,scope?p.scope_hash:p.contract_hash,'Fictional Signer',p.recipient_email,true,(scope?p.scope_snapshot:p.contract_snapshot).consent_text,scope?'verification-scope-001':'verification-contract-002'];
 for(const [k,v] of Object.entries(overrides))params[Number(k)]=v;
 return (await db.query('select hq_record_signing_event($1,$2,$3,$4,$5,$6,$7,$8) id',params)).rows[0].id;
}
await assert.rejects(record(first,'scope'),/superseded/);
await assert.rejects(record(second,'contract'),/scope must be accepted/);
await assert.rejects(record(second,'scope',{2:'a'.repeat(64)}),/snapshot hash/);
await assert.rejects(record(second,'scope',{4:'wrong@example.invalid'}),/recipient does not match/);
await assert.rejects(record(second,'scope',{5:false}),/affirmative consent/);
await assert.rejects(record(second,'scope',{6:'Altered consent'}),/consent language/);
await assert.rejects(record(second,'scope',{7:''}),/assertion reference/);
assert.equal((await db.query('select * from signing_events')).rows.length,0);
const scopeSigned=await record(second,'scope');
await assert.rejects(record(second,'scope',{7:'verification-attempt-003'}),/already been recorded/);
await assert.rejects(record(second,'contract',{3:'Someone Else'}),/signer must match/);
await assert.rejects(record(second,'contract',{7:'verification-scope-001'}),/duplicate key/);
const contractSigned=await record(second,'contract');
assert.notEqual(scopeSigned,contractSigned);
assert.equal((await db.query('select count(*)::int n from signing_events')).rows[0].n,2);
const events=(await db.query('select * from signing_events where packet_id=$1 order by signed_at',[second.id])).rows;
assert.equal(events[0].kind,'scope');assert.equal(events[1].kind,'contract');
assert.equal(events[0].snapshot_hash,second.scope_hash);assert.equal(events[1].snapshot_hash,second.contract_hash);
assert.equal(events[0].signer_name,'Fictional Signer');assert(events[0].signed_at);assert(events[1].signed_at);
assert.equal((await db.query('select count(*)::int n from signing_audit_events where packet_id=$1',[second.id])).rows[0].n,3);
// Service role itself has no direct table mutation grant.
await assert.rejects(db.query('delete from signing_events where id=$1',[scopeSigned]),/permission denied/);
await db.exec('reset role');
// Maintenance-level writes still hit append-only controls.
await assert.rejects(db.query('update signing_packets set version=99 where id=$1',[second.id]),/append-only/);
await assert.rejects(db.query('delete from signing_events where id=$1',[scopeSigned]),/append-only/);
await assert.rejects(db.query('delete from signing_audit_events where packet_id=$1',[second.id]),/append-only/);
assert.equal((await db.query('select status from documents where id=$1',[estimate])).rows[0].status,'draft');
// A live estimate change makes a prepared unsigned snapshot un-signable; proof remains.
await role('authenticated',ids.owner);
const third=await prepare('Fictional reviewed contract - v3');
await db.query('update documents set title=$1 where id=$2',['Changed scope title',estimate]);
await role('service_role');
await assert.rejects(record(third,'scope',{7:'verification-scope-004'}),/estimate changed/);
await role('authenticated',ids.other);
assert.equal((await db.query('select * from signing_events')).rows.length,0);
assert.equal((await db.query('select * from signing_audit_events')).rows.length,0);
console.log('PASS: staged v7 migrations: separate versioned contract-draft/packet hashes, consent and signer binding, scope-before-contract, server-only recording, duplicate/supersession/replay and immutable proof, no status mutation, tenant isolation; all synthetic local PostgreSQL fixtures.');
} finally {await db.close()}
