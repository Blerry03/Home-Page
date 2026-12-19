export const sharedCoreTables=['clients','contacts','properties','jobs','documents'] as const;
export const workspaceSyncInterval=15_000;
export const fullRefreshInterval=90_000;
export type WorkspaceSyncCursor={marker:string|null;lastFullRefresh:number};
export function needsWorkspaceRefresh(cursor:WorkspaceSyncCursor,marker:string,now:number,force=false){
 return force||cursor.marker!==marker||!cursor.lastFullRefresh||now-cursor.lastFullRefresh>=fullRefreshInterval;
}
// Match the values originally shown in a form. A changed row should not be silently overwritten.
export function originalScalarFields(original:Record<string,unknown>,patch:Record<string,unknown>){
 return Object.keys(patch).flatMap(key=>{
  const value=original[key];
  return key!=='organization_id'&&(value===null||typeof value==='string'||typeof value==='boolean'||typeof value==='number')?[[key,value] as const]:[];
 });
}
