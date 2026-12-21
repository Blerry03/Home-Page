export class HqAuthFailure extends Error {
 readonly status:401|403|503;
 constructor(message:string,status:401|403|503){super(message);this.name='HqAuthFailure';this.status=status;}
}
export function hqAuthFailure(error?:{code?:string;message?:string;status?:number}|null){
 const detail=[error?.code,error?.message].filter(Boolean).join(' ');
 if(/invalid[ _-]+api[ _-]+key|no api key found|UNAUTHORIZED_INVALID_API_KEY/i.test(detail))
  return new HqAuthFailure('HQ email setup needs a valid server database key. Your draft is saved. Signing in again won’t fix this.',503);
 if(error&&(error.status===0||!error.status||error.status>=500||error.status===429))
  return new HqAuthFailure('HQ couldn’t verify your session right now. No email was sent. Try again in a moment.',503);
 return new HqAuthFailure('Your HQ session expired. Please sign in again.',401);
}
