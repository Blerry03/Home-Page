import type {Client,Property,Store} from './data';
export function initialProperty(form:Record<string,string>):Omit<Property,'id'|'client_id'|'organization_id'>|null {
 const street=form.first_property_street?.trim(),city=form.first_property_city?.trim();
 if(!street||!city)return null;
 return {label:form.first_property_label?.trim()||'Main property',address_line1:street,city,state:form.first_property_state?.trim().toUpperCase()||'MI',postal_code:form.first_property_zip?.trim()||'',notes:null};
}
export function initialPropertyError(form:Record<string,string>):string|null{
 const anyEntered=['first_property_street','first_property_city','first_property_label','first_property_state','first_property_zip'].some(key=>form[key]?.trim());
 return anyEntered&&!initialProperty(form)?'Enter both the street address and city for the first property, or leave all property fields blank.':null;
}
export function filterCustomers(store:Store,query:string):Client[]{
 const terms=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 if(!terms.length)return [];
 const phoneQuery=/^[+\d\s().-]+$/.test(query.trim())?query.replace(/\D/g,''):'';
 return store.clients.filter(client=>{
  const contacts=store.contacts.filter(c=>c.client_id===client.id),properties=store.properties.filter(p=>p.client_id===client.id);
  const values=[client.name,client.phone,...contacts.flatMap(c=>[c.name,c.email,c.phone]),...properties.flatMap(p=>[p.label,p.address_line1,p.city,p.state,p.postal_code])].filter(Boolean).join(' ').toLowerCase();
  return terms.every(term=>values.includes(term))||Boolean(phoneQuery&&[client.phone,...contacts.map(c=>c.phone)].some(p=>p?.replace(/\D/g,'').includes(phoneQuery)));
 }).sort((a,b)=>a.name.localeCompare(b.name));
}
