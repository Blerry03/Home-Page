export type JobChecklistItem={
 id:string;organization_id:string;job_id:string;title:string;done:boolean;completed_at:string|null;created_at:string;updated_at?:string;
};
export const checklistKey=(organizationId:string)=>'jtg-job-checklist-v1-'+organizationId;
export const gutterChecklist=[
 'Confirm the customer, service address and scope',
 'Verify measurements and required materials',
 'Review site conditions, access and equipment',
 'Complete the work and check the installation',
 'Capture finished project photos',
 'Clean the site and complete the final walkthrough',
] as const;
export function missingChecklistTitles(items:JobChecklistItem[],requested:readonly string[]){
 const used=new Set(items.map(i=>i.title.trim().toLowerCase()));const result:string[]=[];
 for(const raw of requested){const title=raw.trim(),normalized=title.toLowerCase();if(title&&title.length<=160&&!used.has(normalized)){used.add(normalized);result.push(title);}}
 return result;
}
export function checklistProgress(items:JobChecklistItem[]){return {done:items.filter(i=>i.done).length,total:items.length};}
