'use client';
import {useEffect,useRef,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {needsWorkspaceRefresh,sharedCoreTables,workspaceSyncInterval,type WorkspaceSyncCursor} from '../lib/workspace-sync';
export function useWorkspaceSync({db,org,user,paused,refresh}:{db:SupabaseClient|null;org:string|null;user:string|null;paused:boolean;refresh:(org:string)=>Promise<boolean>}){
 const [status,setStatus]=useState<'checking'|'current'|'waiting'>('checking');
 const [lastChecked,setLastChecked]=useState<number|null>(null);
 const current=useRef<{key:string;cursor:WorkspaceSyncCursor}|null>(null);
 const trigger=useRef<()=>void>(()=>{});
 useEffect(()=>{
  const key=db&&org&&user?user+':'+org:'';
  if(!key||!db||!org){current.current=null;return;}
  if(current.current?.key!==key){current.current={key,cursor:{marker:null,lastFullRefresh:0}};setStatus('checking');setLastChecked(null);}
  if(paused)return;
  let stopped=false,busy=false;
  const entry=current.current;
  async function check(force=false){
   if(stopped||busy||entry!==current.current||!force&&document.visibilityState!=='visible')return;
   busy=true;
   try{
    const activity=await db!.from('hq_activity').select('id').eq('organization_id',org!).in('record_table',[...sharedCoreTables]).order('occurred_at',{ascending:false}).order('id',{ascending:false}).limit(1);
    if(stopped||entry!==current.current)return;
    const marker=activity.error?'activity-unavailable':String(activity.data?.[0]?.id??'empty');
    const now=Date.now();
    if(needsWorkspaceRefresh(entry!.cursor,marker,now,force)){
     const ok=await refresh(org!);
     if(stopped||entry!==current.current)return;
     if(!ok){setStatus('waiting');return;}
     entry!.cursor={marker,lastFullRefresh:now};
    }
    setLastChecked(now);setStatus('current');
   }catch{if(!stopped&&entry===current.current)setStatus('waiting');}
   finally{busy=false;}
  }
  const wake=()=>{if(document.visibilityState==='visible')void check();};
  const manual=()=>void check(true);trigger.current=manual;
  void check();
  const timer=window.setInterval(wake,workspaceSyncInterval);
  document.addEventListener('visibilitychange',wake);window.addEventListener('focus',wake);window.addEventListener('online',wake);
  return()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('focus',wake);window.removeEventListener('online',wake);if(trigger.current===manual)trigger.current=()=>{};};
 },[db,org,user,paused,refresh]);
 return {status:paused?'paused':status,lastChecked,refreshNow:()=>trigger.current()};
}
