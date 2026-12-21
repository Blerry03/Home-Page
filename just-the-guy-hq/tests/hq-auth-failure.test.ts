import assert from 'node:assert/strict';
import test from 'node:test';
import {hqAuthFailure} from '../lib/hq-auth-failure.ts';
test('Supabase rejects a server key without blaming the phone session',()=>{
 for(const error of [{message:'Invalid API key',status:401},{code:'UNAUTHORIZED_INVALID_API_KEY',status:401}]){
  const result=hqAuthFailure(error);
  assert.equal(result.status,503);
  assert.match(result.message,/server database key/i);
  assert.doesNotMatch(result.message,/session expired/i);
 }
});
test('expired sessions remain unauthorized and upstream outages fail closed',()=>{
 assert.equal(hqAuthFailure({code:'session_expired',status:401}).status,401);
 assert.equal(hqAuthFailure(null).status,401);
 assert.equal(hqAuthFailure({message:'upstream internal diagnostic',status:502}).status,503);
 assert.doesNotMatch(hqAuthFailure({message:'upstream internal diagnostic',status:502}).message,/diagnostic/);
});
