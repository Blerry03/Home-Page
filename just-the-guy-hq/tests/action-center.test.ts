import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attentionItems} from '../lib/action-center.ts';
import {demoStore} from '../lib/data.ts';
const today='2026-12-18';
test('action center orders real next steps and isolates other workspaces',()=>{
 const s=demoStore(),base=s.jobs[0],doc=s.documents[0];
 s.jobs=[{...base,id:'late',scheduled_date:'2026-12-17'}, {...base,id:'today',scheduled_date:today}, {...base,id:'approved',status:'approved',scheduled_date:null},{...base,id:'done',status:'complete'}, {...base,id:'invoiced',status:'complete'}, {...base,id:'foreign',organization_id:'other',scheduled_date:'2026-12-17'}];
 s.documents=[{...doc,id:'overdue',kind:'invoice',status:'sent',due_date:'2026-12-17'}, {...doc,id:'paid',kind:'invoice',status:'paid',due_date:'2026-12-17'}, {...doc,id:'notdue',kind:'invoice',status:'sent',due_date:today},{...doc,id:'staleestimate',status:'sent',expiration_date:'2026-12-17'}, {...doc,id:'draft',kind:'estimate',status:'draft'}, {...doc,id:'linked',kind:'invoice',status:'draft',job_id:'invoiced'}, {...doc,id:'foreign',organization_id:'other'},{...doc,id:'archived',archived_at:'2026-12-17T12:00:00Z'}];
 assert.deepEqual(attentionItems(s,'demo',today).map(i=>i.reason),['late_job','past_due','schedule_approved','expired_estimate','prepare_invoice','draft_estimate','draft_invoice']);
 assert(!attentionItems(s,'demo',today).some(i=>['today','paid','foreign','notdue','invoiced'].includes(i.record.id)));
});
test('void invoice does not hide an unbilled completed work order; closed work does not appear',()=>{
 const s=demoStore(),j=s.jobs[0],d=s.documents[1];
 s.jobs=[{...j,status:'complete'}, {...j,id:'closed',status:'closed',scheduled_date:'2026-12-17'}];
 s.documents=[{...d,status:'void'}];
 assert.deepEqual(attentionItems(s,'demo',today).map(i=>i.reason),['prepare_invoice']);
});
