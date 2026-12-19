import type {Store} from './data';
export function customerRemovalBlock(store:Store,id:string,org:string,allowContacts:boolean){
 const owns=(row:{client_id:string;organization_id:string})=>row.client_id===id&&row.organization_id===org;
 const details=[
  [store.jobs.filter(owns).length,'job','jobs'],
  [store.documents.filter(owns).length,'estimate or invoice','estimates or invoices'],
  [store.properties.filter(owns).length,'service property','service properties'],
  [allowContacts?0:store.contacts.filter(owns).length,'contact','contacts'],
 ] as const;
 const linked=details.filter(([count])=>count).map(([count,one,many])=>count+' '+(count===1?one:many));
 return linked.length?'This customer is linked to '+linked.join(', ')+'. Nothing was deleted.':null;
}
