'use client';
import {PackageCheck} from 'lucide-react';
import {type SpecialOrderDraft,specialOrderNotice} from '../lib/special-order';
import {RequiredMark,OptionalMark} from './billing-field-marker';
export default function SpecialOrderFields({value,onChange,disabled=false}:{value:SpecialOrderDraft;onChange:(value:SpecialOrderDraft)=>void;disabled?:boolean}){
 return <section className="hqJobFiles" aria-label="Special-order materials">
  <label style={{display:'flex',alignItems:'center',gap:10,margin:0,fontWeight:700}}><input type="checkbox" style={{width:'auto'}} checked={value.enabled} disabled={disabled} onChange={e=>onChange({...value,enabled:e.target.checked})}/><PackageCheck size={19} aria-hidden="true" style={{color:'#277443',flex:'none'}}/><span>Special-order or nonreturnable materials<OptionalMark/></span></label>
  <p className="muted" style={{margin:'7px 0 0'}}>Check this only for materials specifically ordered or custom fabricated for this customer. It adds a separate acknowledgment to their estimate signing steps.</p>
  {value.enabled&&<div style={{marginTop:12}}>
   <label>Special-order material / color<RequiredMark/><textarea rows={3} value={value.details} disabled={disabled} maxLength={2000} onChange={e=>onChange({...value,details:e.target.value})} placeholder="Example: 6-inch coil, custom copper penny color, supplier will not accept returns after cutting."/></label>
   <label>Maximum material cancellation charge ($)<OptionalMark/><input type="number" min="0" max="10000000" step="0.01" placeholder="Leave blank if not quoted" value={value.maximumAmount??''} disabled={disabled} onChange={e=>onChange({...value,maximumAmount:e.target.value===''?null:Number(e.target.value)})}/></label>
   <p className="muted">An optional disclosed cap, not an automatic charge or internal inventory cost. Actual documented loss may be lower.</p>
   <div className="hqCaution"><strong>Customer acknowledgment (draft for legal review)</strong><p>{specialOrderNotice}</p></div>
  </div>}
 </section>;
}
