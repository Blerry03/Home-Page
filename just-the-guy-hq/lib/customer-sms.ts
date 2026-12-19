export const smsUuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export const smsSid=/^SM[a-f0-9]{32}$/i;
export function usSmsPhone(input:unknown){
 if(typeof input!=='string'||!/^[+0-9().\s-]{10,40}$/.test(input))return null;
 const digits=input.replace(/\D/g,'');
 const national=digits.length===11&&digits.startsWith('1')?digits.slice(1):digits;
 return /^[2-9]\d{2}[2-9]\d{6}$/.test(national)?'+1'+national:null;
}
export function smsOptOut(body:string,providerType?:string){
 return providerType?.toUpperCase()==='STOP'||/^(STOP|STOPALL|UNSUBSCRIBE|CANCEL|END|QUIT|OPTOUT|REVOKE)$/i.test(body.trim());
}
export function manualSmsBody(input:unknown){
 if(typeof input!=='string')return null;
 const message=input.trim();
 if(!message||message.length>1200||/[\x00-\x08\x0b-\x1f\x7f]/.test(message))return null;
 return 'Just The Guy Gutters & Exteriors: '+message+'\nReply STOP to opt out.';
}
