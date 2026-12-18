import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checklistProgress,missingChecklistTitles,type JobChecklistItem} from '../lib/job-checklist.ts';
const existing:JobChecklistItem={id:'1',organization_id:'demo',job_id:'j1',title:'Verify measurements',done:true,completed_at:'2026-12-18',created_at:'2026-12-18'};
test('checklist templates and custom tasks avoid normalized duplicate titles',()=>{
 assert.deepEqual(missingChecklistTitles([existing],[' VERIFY MEASUREMENTS ','Capture photos','capture photos','','Clean site']),['Capture photos','Clean site']);
});
test('job checklist progress uses completed records only',()=>{
 assert.deepEqual(checklistProgress([existing,{...existing,id:'2',done:false,completed_at:null}]),{done:1,total:2});
 assert.deepEqual(checklistProgress([]),{done:0,total:0});
});
