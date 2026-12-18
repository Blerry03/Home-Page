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
for(const name of ['schema.sql','upgrade-v0.5.sql','upgrade-v0.6.sql','upgrade-v0.7.sql','upgrade-v0.8.sql','upgrade-phase1-shared-admin.sql','upgrade-phase1-authenticated-grants.sql','upgrade-billing-foundation-v1.sql','upgrade-billing-conversion-v2.sql','upgrade-job-conversion-v3.sql','upgrade-job-checklists-v4.sql','upgrade-job-files-v5.sql','upgrade-property-photos-v6.sql','upgrade-signing-v7.sql','upgrade-special-order-v8.sql','upgrade-document-display-v9.sql','upgrade-website-inquiries-v10.sql']){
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
// Existing contacts and a separate organization are used strictly as synthetic fixtures.
await db.exec('reset role');
const otherClient='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const ambiguousClient='ffffffff-ffff-4fff-8fff-ffffffffffff';
await db.query("insert into clients(id,organization_id,name,phone) values($1,$2,'Other customer','555-010-1111'),($3,$4,'Conflicting match','555-010-2222')",[otherClient,ids.otherorg,ambiguousClient,ids.org]);
await db.query("update clients set phone='(555) 010-1111' where id=$1",[ids.client]);
await db.query("insert into contacts(organization_id,client_id,name,email,phone) values($1,$2,'Example','EMAIL@example.invalid','555-010-1111')",[ids.org,ids.client]);
await role('authenticated',ids.owner);
const params=[ids.org,'website_relay','event-1','Example','Contact','email@example.invalid','+1 (555) 010-1111','Synthetic gutters request','2026-12-18T12:00:00-05:00'];
const sql="select hq_ingest_website_inquiry($1,$2,$3,$4,$5,$6,$7,$8,$9) id";
await assert.rejects(db.query(sql,params),/permission denied/);
await role('anon');await assert.rejects(db.query(sql,params),/permission denied/);
await role('service_role');
const {rows:[first]}=await db.query(sql,params);
const {rows:[repeat]}=await db.query(sql,params);assert.equal(first.id,repeat.id);
await assert.rejects(db.query(sql,[...params.slice(0,7),'Changed payload',params[8]]),/different payload/);
await assert.rejects(db.query(sql,[...params.slice(0,5),'invalid-email',...params.slice(6)]),/Invalid email/);
await assert.rejects(db.query(sql,[...params.slice(0,5),null,null,...params.slice(7)]),/Email or phone required/);
const {rows:[distinct]}=await db.query(sql,[...params.slice(0,2),'event-2',...params.slice(3,7),'A distinct new request',params[8]]);assert.notEqual(first.id,distinct.id);
const {rows:[conflict]}=await db.query(sql,[ids.org,'duda_contact','event-3','Example','Conflict','email@example.invalid','555-010-2222','Ambiguous matching contacts','12/18/2026 12:05:00']);
const {rows:[unmatched]}=await db.query(sql,[ids.org,'duda_contact','event-4','Fictitious','New Lead','new@example.invalid','555-010-3333','New inquiry','12/18/2026 12:06:00']);
const {rows:[newAgain]}=await db.query(sql,[ids.org,'duda_contact','event-5','Fictitious','New Lead','new@example.invalid','5550103333','Second visit request','12/18/2026 12:07:00']);
const received=(await db.query("select id,match_state,suggested_client_id,linked_client_id,status from website_inquiries where organization_id=$1",[ids.org])).rows;
assert.equal(received.length,5);assert.equal(received.find(x=>x.id===first.id).suggested_client_id,ids.client);
assert.equal(received.find(x=>x.id===first.id).match_state,'possible_match');
assert.equal(received.find(x=>x.id===conflict.id).match_state,'ambiguous');
assert.equal(received.find(x=>x.id===conflict.id).suggested_client_id,null);
assert.equal(received.find(x=>x.id===unmatched.id).match_state,'unmatched');
assert(received.every(x=>x.status==='new'&&x.linked_client_id===null));
await assert.rejects(db.query("delete from website_inquiries"),/permission denied/);
await role('authenticated',ids.owner);
const originalClients=(await db.query("select count(*)::int n from clients")).rows[0].n;
await assert.rejects(db.query("select hq_link_website_inquiry($1,$2,null,true)",[ids.org,first.id]),/Matching CRM contact exists/);
await assert.rejects(db.query("select hq_link_website_inquiry($1,$2,null,true)",[ids.org,conflict.id]),/Matching CRM contact exists/);
await assert.rejects(db.query("select hq_link_website_inquiry($1,$2,$3,false)",[ids.org,conflict.id,otherClient]),/workspace/);
const {rows:[link]}=await db.query("select hq_link_website_inquiry($1,$2,$3,false) id",[ids.org,first.id,ids.client]);assert.equal(link.id,ids.client);
assert.equal((await db.query("select count(*)::int n from clients")).rows[0].n,originalClients);
const {rows:[created]}=await db.query("select hq_link_website_inquiry($1,$2,null,true) id",[ids.org,unmatched.id]);
assert.equal((await db.query("select count(*)::int n from clients")).rows[0].n,originalClients+1);
assert.equal((await db.query("select email from contacts where client_id=$1",[created.id])).rows[0].email,'new@example.invalid');
const {rows:[createdRetry]}=await db.query("select hq_link_website_inquiry($1,$2,null,true) id",[ids.org,unmatched.id]);assert.equal(createdRetry.id,created.id);
await assert.rejects(db.query("select hq_link_website_inquiry($1,$2,null,true)",[ids.org,newAgain.id]),/Matching CRM contact exists/);
await db.query("select hq_set_website_inquiry_status($1,$2,'closed')",[ids.org,first.id]);
assert.equal((await db.query("select status from website_inquiries where id=$1",[first.id])).rows[0].status,'closed');
await db.query("select hq_set_website_inquiry_status($1,$2,'new')",[ids.org,first.id]);
assert.equal((await db.query("select status from website_inquiries where id=$1",[first.id])).rows[0].status,'linked');
assert.equal((await db.query("select * from jobs")).rows.length,0);
assert.equal((await db.query("select * from documents")).rows.length,0);
await role('authenticated',ids.other);
assert.equal((await db.query("select * from website_inquiries")).rows.length,0);
await assert.rejects(db.query("select hq_link_website_inquiry($1,$2,null,true)",[ids.org,newAgain.id]),/Not authorized/);
await assert.rejects(db.query("select hq_set_website_inquiry_status($1,$2,'closed')",[ids.org,newAgain.id]),/Not authorized/);
console.log('PASS: staged v10 server-only intake, exact duplicate/idempotent delivery, payload conflict, normalized matching, ambiguous and missing CRM matches, explicit linked/new customer, repeat conversion duplicate prevention, internal statuses, no auto CRM creation or jobs/documents, tenant isolation; synthetic local fixtures.');
} finally {await db.close()}
