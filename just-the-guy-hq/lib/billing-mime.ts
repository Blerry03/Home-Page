import {validBillingEmail} from './billing-delivery.ts';
export type BillingAttachment={filename:string;mimeType:string;bytes:Uint8Array};
const types=new Set(['application/pdf','image/jpeg','image/png','image/webp']);
const encode=(bytes:Uint8Array)=>{let value='';for(let i=0;i<bytes.length;i+=8192)value+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(value);};
const utf8=(s:string)=>new TextEncoder().encode(s);
const wrap=(bytes:Uint8Array)=>encode(bytes).match(/.{1,76}/g)?.join('\r\n')||'';
export function makeBillingMime(input:{sender:string;recipient:string;subject:string;text:string;html:string;attachments:BillingAttachment[];inlineLogo?:Uint8Array}){
 if(!validBillingEmail(input.sender)||!validBillingEmail(input.recipient))throw Error('Invalid email address.');
 if(input.attachments.some(a=>!types.has(a.mimeType)||!a.bytes.length))throw Error('Unsupported or empty attachment.');
 if(input.attachments.reduce((sum,a)=>sum+a.bytes.length,0)+(input.inlineLogo?.length||0)>20*1024*1024)throw Error('Attachments are too large. Select fewer photos.');
 const mixed='jtg-mixed-'+crypto.randomUUID(),alternate='jtg-alt-'+crypto.randomUUID(),related='jtg-related-'+crypto.randomUUID();
 const mime=[
  `From: Just The Guy Gutters & Exteriors <${input.sender}>`,`To: <${input.recipient}>`,`Reply-To: ${input.sender}`,`Subject: =?UTF-8?B?${encode(utf8(input.subject))}?=`,'MIME-Version: 1.0',`Content-Type: multipart/mixed; boundary="${mixed}"`,'',
  `--${mixed}`,...(input.inlineLogo?[`Content-Type: multipart/related; boundary="${related}"`,'',`--${related}`]:[]),`Content-Type: multipart/alternative; boundary="${alternate}"`,'',
  `--${alternate}`,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',wrap(utf8(input.text)),
  `--${alternate}`,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',wrap(utf8(input.html)),`--${alternate}--`,...(input.inlineLogo?[`--${related}`,'Content-Type: image/png','Content-Transfer-Encoding: base64','Content-ID: <jtg-brand-logo>','Content-Disposition: inline','',wrap(input.inlineLogo),`--${related}--`]:[]),
  ...input.attachments.flatMap(a=>{const filename=a.filename.replace(/[^a-zA-Z0-9._-]/g,'-').slice(0,160)||'attachment';return [`--${mixed}`,`Content-Type: ${a.mimeType}; name="${filename}"`,'Content-Transfer-Encoding: base64',`Content-Disposition: attachment; filename="${filename}"`,'',wrap(a.bytes)]}),
  `--${mixed}--`,''
 ].join('\r\n');
 return encode(utf8(mime)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
