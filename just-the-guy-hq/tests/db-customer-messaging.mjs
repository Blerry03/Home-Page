import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite(),root=new URL('../supabase/',import.meta.url);
try{
 await db.exec(`create role authenticated;create role anon;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon,service_role;grant execute on function auth.uid() to authenticated,anon,service_role;
 grant usage on schema public to authenticated,anon,service_role;`);
 for(const name of ['schema.sql','upgrade-v0.5.sql','upgrade-v0.6.sql','upgrade-v0.7.sql','upgrade-v0.8.sql','upgrade-phase1-shared-admin.sql','upgrade-phase1-authenticated-grants.sql','upgrade-billing-foundation-v1.sql','upgrade-customer-messaging-v11.sql','upgrade-customer-sms-v13.sql']){
  await db.exec(fs.readFileSync(new URL(name,root),'utf8').replace('create extension if not exists pgcrypto;',''));
 }
 const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',staff='33333333-3333-4333-8333-333333333333',org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',otherOrg='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',client='cccccccc-cccc-4ccc-8ccc-cccccccccccc',otherClient='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 await db.query('insert into auth.users values($1),($2),($3)',[owner,other,staff]);
 await db.query("insert into organizations(id,name,owner_id) values($1,'Synthetic contractor',$2),($3,'Unrelated workspace',$4)",[org,owner,otherOrg,other]);
 await db.query('insert into hq_admin_memberships values($1,$2)',[org,staff]);
 await db.query("insert into clients(id,organization_id,name) values($1,$2,'Sample Customer'),($3,$4,'Unrelated Customer')",[client,org,otherClient,otherOrg]);
 async function role(which,uid=''){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role '+which)}
 await role('authenticated',owner);
 const {rows:[note]}=await db.query("insert into customer_messages(organization_id,client_id,kind,body) values($1,$2,'internal_note','Internal team handoff') returning id,actor_id,kind,provider_message_id,created_at",[org,client]);
 assert.equal(note.actor_id,owner);assert.equal(note.kind,'internal_note');assert.equal(note.provider_message_id,null);assert.ok(note.created_at);
 await assert.rejects(db.query("insert into customer_messages(organization_id,client_id,kind,body) values($1,$2,'outbound','Fake sent text')",[org,client]),/row-level security|check constraint/);
 await assert.rejects(db.query("insert into customer_messages(organization_id,client_id,kind,body,provider_message_id) values($1,$2,'inbound','Fake inbound','fake-provider-id')",[org,client]),/permission denied/);
 await assert.rejects(db.query("insert into customer_messages(organization_id,client_id,kind,body,actor_id) values($1,$2,'internal_note','Spoofed actor',$3)",[org,client,staff]),/permission denied/);
 await assert.rejects(db.query("insert into customer_messages(organization_id,client_id,kind,body,created_at) values($1,$2,'internal_note','Spoofed time','2000-01-01')",[org,client]),/permission denied/);
 await assert.rejects(db.query("insert into customer_messages(organization_id,client_id,kind,body) values($1,$2,'internal_note','Foreign client')",[org,otherClient]),/foreign key constraint/);
 await assert.rejects(db.query("update customer_messages set body='Edited' where id=$1",[note.id]),/permission denied/);
 await assert.rejects(db.query("delete from customer_messages where id=$1",[note.id]),/permission denied/);
 await role('authenticated',staff);
 assert.equal((await db.query('select id from customer_messages where organization_id=$1',[org])).rows.length,1);
 const {rows:[draft]}=await db.query("insert into customer_messages(organization_id,client_id,kind,body) values($1,$2,'outbound_draft','Unsent customer reply') returning id,actor_id,kind",[org,client]);
 assert.equal(draft.actor_id,staff);assert.equal(draft.kind,'outbound_draft');
 await role('authenticated',owner);
 assert.equal((await db.query('select id from customer_messages where client_id=$1',[client])).rows.length,2);
 const audit=(await db.query("select actor_id,record_table,record_id,action from hq_activity where record_table='customer_messages' order by occurred_at")).rows;
 assert.equal(audit.length,2);assert.equal(audit[0].actor_id,owner);assert.equal(audit[1].actor_id,staff);
 await role('authenticated',other);
 assert.deepEqual((await db.query('select * from customer_messages where organization_id=$1',[org])).rows,[]);
 await assert.rejects(db.query("insert into customer_messages(organization_id,client_id,kind,body) values($1,$2,'internal_note','Unauthorized')",[org,client]),/row-level security/);
 await role('anon');
 await assert.rejects(db.query("select * from customer_messages"),/permission denied/);
 await role('service_role');
 // Synthetic verified-provider event exercises the future idempotency boundary only.
 await db.query("insert into customer_messages(organization_id,client_id,kind,body,provider_message_id) values($1,$2,'inbound','Synthetic incoming provider event','fixture-provider-1')",[org,client]);
 await assert.rejects(db.query("insert into customer_messages(organization_id,client_id,kind,body,provider_message_id) values($1,$2,'inbound','Duplicate callback','fixture-provider-1')",[org,client]),/duplicate key/);
 await role('authenticated',staff);
 assert.equal((await db.query("select * from customer_messages where client_id=$1 and kind='inbound'",[client])).rows.length,1);
 await assert.rejects(db.query('select hq_sms_customer_match($1,$2)',[org,'5175550123']),/permission denied/);
 await assert.rejects(db.query('select * from customer_sms_opt_outs'),/permission denied/);
 await db.exec('reset role');await db.query("update clients set phone='(517) 555-0123' where id=$1",[client]);
 await role('service_role');
 const match=(await db.query('select hq_sms_customer_match($1,$2) id',[org,'5175550123'])).rows[0].id;
 assert.equal(match,client);assert.equal((await db.query('select hq_sms_customer_match($1,$2) id',[otherOrg,'5175550123'])).rows[0].id,null);
 const attemptParams=[org,'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',client,staff,'+15175550123'];
 const attempt='insert into customer_sms_attempts(organization_id,request_id,client_id,actor_id,recipient) values($1,$2,$3,$4,$5)';
 await db.query(attempt,attemptParams);await assert.rejects(db.query(attempt,attemptParams),/duplicate key/);
 await db.query('insert into customer_sms_opt_outs(organization_id,phone) values($1,$2)',[org,'+15175550123']);
 assert.equal((await db.query('select phone from customer_sms_opt_outs where organization_id=$1',[org])).rows.length,1);
 await role('authenticated',staff);await assert.rejects(db.query('select * from customer_sms_attempts'),/permission denied/);
 await db.exec('reset role');await db.query("insert into clients(organization_id,name,phone) values($1,'Duplicate number','1-517-555-0123')",[org]);
 await role('service_role');assert.equal((await db.query('select hq_sms_customer_match($1,$2) id',[org,'5175550123'])).rows[0].id,null);
 console.log('PASS workspace owner/admin shared history and private drafts/notes, cross-tenant denial, no spoofed sender/time/provider delivery, immutable records and provider callback dedupe foundation');
}finally{await db.close()}
