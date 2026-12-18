export type SpecialOrderDraft={enabled:boolean;details:string;maximumAmount:number|null};
export const noSpecialOrder:SpecialOrderDraft={enabled:false,details:'',maximumAmount:null};
export const specialOrderNotice='If the customer cancels after any applicable statutory cancellation right expires, reasonable, documented and genuinely unrecoverable costs for the specifically approved materials may be charged as permitted by law, less recoverable value from return, resale, reuse or salvage. This does not waive cancellation or refund rights or impose an automatic forfeiture.';
export function normalizedSpecialOrder(value:SpecialOrderDraft):SpecialOrderDraft{
 return value.enabled?{enabled:true,details:value.details.trim(),maximumAmount:value.maximumAmount}:noSpecialOrder;
}
export function specialOrderError(value:SpecialOrderDraft){
 if(!value.enabled)return '';
 if(!value.details.trim())return 'Describe the specific special-order material and color before saving.';
 if(value.details.trim().length>2000)return 'Keep the material description under 2,000 characters.';
 if(value.maximumAmount!==null&&(!Number.isFinite(value.maximumAmount)||value.maximumAmount<0||Math.abs(value.maximumAmount*100-Math.round(value.maximumAmount*100))>0.0001||value.maximumAmount>10000000))return 'Enter a valid optional maximum charge, with no more than two decimals.';
 return '';
}
export function specialOrderFromDocument(value:{special_order?:boolean;special_order_details?:string|null;special_order_max_amount?:number|null}):SpecialOrderDraft{
 return normalizedSpecialOrder({enabled:value.special_order===true,details:value.special_order_details||'',maximumAmount:value.special_order_max_amount==null?null:Number(value.special_order_max_amount)});
}
