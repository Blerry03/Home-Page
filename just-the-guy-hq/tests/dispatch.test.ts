import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deletionBlock,jobMatches,overlappingJobs,sortedJobs,shiftDate,matchingCustomers} from '../lib/dispatch.ts';
import {demoStore} from '../lib/data.ts';
const store=demoStore();
const job=store.jobs[0];
test('search finds customer, city, street and phone across fields',()=>{
 assert(jobMatches(job,store,'example owosso'));
 assert(jobMatches(job,store,'123 example street'));
 assert(jobMatches(job,store,'5550100131'));
 assert(!jobMatches(job,store,'not a customer'));
});
test('schedule sorting puts timed appointments before unknown times',()=>{
 assert.deepEqual(sortedJobs([{...job,id:'late',scheduled_start:null},{...job,id:'early',scheduled_start:'08:00'},job]).map(x=>x.id),['early','j1','late']);
});
test('overlap warns only for the overlapping active job, not the same job or adjacent times',()=>{
 assert.equal(overlappingJobs([job],{date:job.scheduled_date,start:'10:00',end:'11:00'}).length,1);
 assert.equal(overlappingJobs([job],{date:job.scheduled_date,start:'12:00',end:'13:00'}).length,0);
 assert.equal(overlappingJobs([job],{id:job.id,date:job.scheduled_date,start:'10:00',end:'11:00'}).length,0);
 assert.equal(overlappingJobs([{...job,status:'complete'}],{date:job.scheduled_date,start:'10:00'}).length,0);
});
test('linked records and issued documents cannot be deleted by accident',()=>{
 assert(deletionBlock(store,'clients','c1'));
 assert(deletionBlock(store,'properties','p1'));
 assert(deletionBlock(store,'jobs','j1'));
 assert(!deletionBlock(store,'clients','c2'));
 assert(deletionBlock({...store,documents:[{...store.documents[0],status:'sent'}]},'documents','d1'));
});

test('calendar next day and week cross month and year boundaries',()=>{
 assert.equal(shiftDate('2026-12-31',1),'2027-01-01');
 assert.equal(shiftDate('2026-12-28',7),'2027-01-04');
 assert.equal(shiftDate('2026-03-08',-1),'2026-03-07');
});
test('customer matching recognizes equivalent phone formats and contact emails',()=>{
 assert.deepEqual(matchingCustomers(store,{name:'  EXAMPLE hoa  '}).map(x=>x.client.id),['c1']);
 assert.deepEqual(matchingCustomers(store,{phone:'+1 (555) 010-0131',email:'APPROVALS@example.com'}).map(x=>x.reasons),[['same phone','same email']]);
 assert.equal(matchingCustomers(store,{phone:'123'}).length,0);
});
