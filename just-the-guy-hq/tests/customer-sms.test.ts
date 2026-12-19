import {test} from 'node:test';
import assert from 'node:assert/strict';
import twilio from 'twilio';
import {manualSmsBody,smsOptOut,usSmsPhone} from '../lib/customer-sms.ts';
test('SMS normalization avoids extensions or foreign destinations and provides sender and stop instruction',()=>{
 assert.equal(usSmsPhone('(517) 555-0123'),'+15175550123');
 for(const input of ['+44 20 7946 0958','517-555-0123 ext 2','555-0123',null])assert.equal(usSmsPhone(input),null);
 assert.equal(manualSmsBody('  Test reply  '),'Just The Guy Gutters & Exteriors: Test reply\nReply STOP to opt out.');
 assert.equal(manualSmsBody(' '.repeat(4)),null);
 assert.equal(manualSmsBody('a'.repeat(1201)),null);
 assert(smsOptOut('  Stop '));assert(smsOptOut('different message','STOP'));assert(!smsOptOut('Do not stop by today'));assert(!smsOptOut('START'));
});
test('Twilio official validator binds callback URL and content with a synthetic fixture',()=>{
 const url='https://example.invalid/api/messages/inbound',secret='synthetic_auth_token';
 const params={From:'+15175550123',Body:'Test reply',MessageSid:'SM'+'0'.repeat(32)};
 const sig=twilio.getExpectedTwilioSignature(secret,url,params);
 assert(twilio.validateRequest(secret,sig,url,params));
 assert(!twilio.validateRequest(secret,sig,url,{...params,Body:'Not the signed message'}));
 assert(!twilio.validateRequest(secret,sig,url+'?other=1',params));
});
