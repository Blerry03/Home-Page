import {test} from 'node:test';
import assert from 'node:assert/strict';
import {needsWorkspaceRefresh,originalScalarFields} from '../lib/workspace-sync.ts';
test('shared refresh reacts to remote changes and periodically reconciles missed changes',()=>{
 const checked={marker:'8',lastFullRefresh:1000};
 assert(!needsWorkspaceRefresh(checked,'8',15000));
 assert(needsWorkspaceRefresh(checked,'9',15000));
 assert(needsWorkspaceRefresh(checked,'8',91000));
 assert(needsWorkspaceRefresh(checked,'8',15000,true));
 assert(needsWorkspaceRefresh({marker:null,lastFullRefresh:0},'empty',100));
});
test('modal save preserves original comparisons including null, false and zero',()=>{
 assert.deepEqual(originalScalarFields({organization_id:'org',phone:null,name:'Old',flag:false,amount:0,other:{}},{organization_id:'org',phone:'123',name:'New',flag:true,amount:42,other:'ignored',absent:'new'}),[['phone',null],['name','Old'],['flag',false],['amount',0]]);
});
