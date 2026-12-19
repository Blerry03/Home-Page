import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const root=new URL('../supabase/',import.meta.url);
const run=(name)=>db.exec(readFileSync(new URL(name,root),'utf8').replace('create extension if not exists pgcrypto;',''));
try{
 await db.exec("create role authenticated; create role anon; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;");
 for(const name of ['schema.sql','upgrade-v0.5.sql','upgrade-v0.6.sql','upgrade-v0.7.sql','upgrade-v0.8.sql','upgrade-phase1-shared-admin.sql','upgrade-phase1-authenticated-grants.sql'])await run(name);
 const users=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444'];
 const org='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 await db.query('insert into auth.users values ($1),($2),($3),($4)',users);
 await db.query("insert into organizations(id,name,owner_id) values($1,'Synthetic shared workspace',$2)",[org,users[0]]);
 await db.query('insert into hq_admin_memberships(organization_id,user_id) values($1,$2),($1,$3)',[org,users[1],users[2]]);
 async function assume(uid){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role authenticated');}
 const cursor=async()=> (await db.query("select id, actor_id, action from hq_activity where organization_id=$1 and record_table='clients' order by occurred_at desc,id desc limit 1",[org])).rows[0];
 await assume(users[0]);
 const [{id}]=(await db.query("insert into clients(organization_id,name) values($1,'Synthetic customer') returning id",[org])).rows;
 const first=await cursor();assert.equal(first.actor_id,users[0]);
 await assume(users[1]);assert.equal((await cursor()).id,first.id);
 assert.equal((await db.query("update clients set name='Team edit' where id=$1 and organization_id=$2 and name='Synthetic customer' returning id",[id,org])).rows.length,1);
 await assume(users[2]);assert.equal((await cursor()).actor_id,users[1]);
 assert.equal((await db.query('select name from clients where id=$1',[id])).rows[0].name,'Team edit');
 assert.equal((await db.query("update clients set name='Stale edit' where id=$1 and organization_id=$2 and name='Synthetic customer' returning id",[id,org])).rows.length,0);
 await db.query("update clients set name='Second team edit' where id=$1 and organization_id=$2",[id,org]);await assume(users[0]);assert.equal((await cursor()).actor_id,users[2]);
 await assume(users[3]);assert.equal(await cursor(),undefined);assert.equal((await db.query('select id from clients where id=$1',[id])).rows.length,0);
 await assert.rejects(db.query("insert into clients(organization_id,name) values($1,'Outsider')",[org]),/row-level security/i);
 console.log('PASS: three distinct identities view the same committed records; activity changes and actor attribution visible to members, stale update refused, outsider blocked.');
}finally{await db.close();}
