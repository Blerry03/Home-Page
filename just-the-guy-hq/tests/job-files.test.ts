import {test} from 'node:test';
import assert from 'node:assert/strict';
import {jobFileError,jobFilePath,maxJobFileBytes} from '../lib/job-files.ts';
test('job file paths use only tenant, work order and generated file id',()=>{assert.equal(jobFilePath({organization_id:'tenant',job_id:'job',id:'file'}),'tenant/job/file')});
test('job files enforce supported formats and sizes',()=>{
 assert.equal(jobFileError({name:'photo.png',type:'image/png',size:123},'after'),'');
 assert.equal(jobFileError({name:'contract.pdf',type:'application/pdf',size:123},'document'),'');
 assert.ok(jobFileError({name:'contract.pdf',type:'application/pdf',size:123},'before'));
 assert.ok(jobFileError({name:'script.svg',type:'image/svg+xml',size:123},'before'));
 assert.ok(jobFileError({name:'huge.png',type:'image/png',size:maxJobFileBytes+1},'before'));
 assert.ok(jobFileError({name:'empty.png',type:'image/png',size:0},'before'));
});
