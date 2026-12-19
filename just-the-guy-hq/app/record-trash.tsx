'use client';
import {useEffect,useRef} from 'react';
import {ArchiveRestore,Trash2} from 'lucide-react';
import {deleteSummary,trashKind,trashLabel,type TrashEntry} from '../lib/record-trash';

export function DeleteRecordDialog({entry,busy,error,onCancel,onDelete}:{entry:TrashEntry;busy:boolean;error:string;onCancel:()=>void;onDelete:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=dialog.current;node?.showModal();return()=>{node?.close()}},[]);
 return <dialog className="hqDeleteDialog" ref={dialog} aria-labelledby="hq-delete-title" aria-describedby="hq-delete-description" onCancel={event=>{event.preventDefault();if(!busy)onCancel()}}>
  <span className="eyebrow">JUST THE GUY HQ</span><h2 id="hq-delete-title">Delete {trashKind(entry.record)}?</h2>
  <strong className="hqDeleteName">{trashLabel(entry.record)}</strong>
  <p id="hq-delete-description">{deleteSummary(entry.record)} You can restore it under Tools → Deleted records.</p>
  {error&&<p role="alert" className="error">{error}</p>}
  <div className="hqDeleteActions"><button type="button" className="outline" autoFocus disabled={busy} onClick={onCancel}>Cancel</button><button type="button" className="hqDangerButton" disabled={busy} onClick={onDelete}><Trash2 size={16}/>{busy?'Deleting…':'Delete '+trashKind(entry.record)}</button></div>
 </dialog>;
}
export function DeletedRecords({entries,busy,onRestore}:{entries:TrashEntry[];busy:boolean;onRestore:(entry:TrashEntry)=>void}){
 return <section className="panel"><div className="panelHead"><div><h3>Deleted records</h3><p className="muted">Restore a customer, job, estimate or invoice without losing its history.</p></div></div>
 {entries.length?entries.map(entry=><div key={entry.table+':'+entry.record.id} className="listRow hqDeletedRow"><div className="rowIcon"><Trash2 size={17}/></div><div className="rowMain"><strong>{trashLabel(entry.record)}</strong><small className="hqDeletedKind">{trashKind(entry.record)} · {new Date(entry.record.archived_at!).toLocaleDateString()}</small></div><button type="button" className="outline" disabled={busy} onClick={()=>onRestore(entry)} aria-label={'Restore '+trashKind(entry.record)+' '+trashLabel(entry.record)}><ArchiveRestore size={16}/> Restore</button></div>):<p className="muted">No deleted records.</p>}
 </section>;
}
