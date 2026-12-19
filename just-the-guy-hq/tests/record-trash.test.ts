import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoStore} from '../lib/data.ts';
import {deleteSummary,liveRecords,setRecordArchived,trashKind,trashedRecords} from '../lib/record-trash.ts';

test('all four record types can be deleted and restored independently without touching linked history',()=>{
 const source=demoStore();
 source.documents[0].status='approved';
 source.documents[1].status='paid';
 const records=[
  {table:'clients',record:source.clients[0]},
  {table:'jobs',record:source.jobs[0]},
  {table:'documents',record:source.documents[0]},
  {table:'documents',record:source.documents[1]},
 ] as const;
 let store=source;
 for(const [i,entry] of records.entries()){
  const next=setRecordArchived(store,entry,'2026-12-19T14:00:0'+i+'.000Z');
  assert.ok(liveRecords(store)[entry.table].some(x=>x.id===entry.record.id));
  assert.ok(!liveRecords(next)[entry.table].some(x=>x.id===entry.record.id));
  assert.equal(next[entry.table].length,store[entry.table].length);
  for(const name of ['clients','contacts','properties','jobs','documents'] as const)if(name!==entry.table)assert.equal(next[name],store[name]);
  store=next;
 }
 const deleted=trashedRecords(store,'demo');
 assert.deepEqual(deleted.map(entry=>trashKind(entry.record)),['invoice','estimate','job','customer']);
 assert.deepEqual(trashedRecords(store,'another'),[]);
 for(const entry of deleted)store=setRecordArchived(store,entry,null);
 assert.equal(trashedRecords(store,'demo').length,0);
 assert.equal(store.documents[0].status,'approved');
 assert.equal(store.documents[1].status,'paid');
 assert.equal(store.documents[1].job_id,source.jobs[0].id);
 assert.equal(store.jobs[0].client_id,source.clients[0].id);
 assert.equal(store.contacts,source.contacts);
 assert.equal(store.properties,source.properties);
});
test('wrong workspace and stale deletion requests leave the record alone',()=>{
 const source=demoStore(),record=source.clients[0];
 const bad=setRecordArchived(source,{table:'clients',record:{...record,organization_id:'other'}},'2026-12-19T14:00:00.000Z');
 assert.equal(bad.clients[0],record);
 const next=setRecordArchived(source,{table:'clients',record},'2026-12-19T14:00:00.000Z');
 const stale=setRecordArchived(next,{table:'clients',record},null);
 assert.equal(stale.clients[0],next.clients[0]);
 assert.match(deleteSummary(source.documents[1]),/does not void/);
});
