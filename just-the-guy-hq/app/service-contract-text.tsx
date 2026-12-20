/** Render the exact stored contract copy with readable numbered section headings. */
export default function ServiceContractText({text}:{text:string}){
 return <div className="hqServiceContract" aria-label="Full service contract">{text.split(/(?:\r?\n){2,}/).map((paragraph,index)=>{
  const match=paragraph.match(/^(\d+\. [^\r\n]+)\r?\n([\s\S]*)$/);
  if(/^Authorization and signatures$|^Optional attachment: Special-order material acknowledgment$/.test(paragraph))return <h4 key={index}>{paragraph}</h4>;
  return match?<section key={index}><h4>{match[1]}</h4><p>{match[2]}</p></section>:<p key={index} className={paragraph.startsWith('DEMONSTRATION ONLY')||paragraph.startsWith('NOT FOR CUSTOMER USE')?'hqContractWarning':paragraph.startsWith('JUST THE GUY')?'hqContractHeading':undefined}>{paragraph}</p>;
 })}</div>;
}
