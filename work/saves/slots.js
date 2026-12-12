import { assertCampaign } from './check.js';

// Manual snapshots live outside the synchronous autosave. Failed writes
// only affect their own transaction. Resolve after commit, not on put().
export const SLOT_COUNT=3;
const storage='asterion-broken-tide';
const table='campaigns';
const unavailable='Save slots are unavailable in this browser. You can still use files.';
const failure='Could not update the slot. Check available storage or export a file.';
const stale='This slot changed in another tab. Check the updated list and try again.';

function open() {
  return new Promise((resolve,reject)=>{
    let request,blocked=false;
    const fail=()=>{blocked=true;reject(new Error(unavailable));};
    try {request=indexedDB.open(storage,1);} catch {fail();return;}
    request.onupgradeneeded=()=>request.result.createObjectStore(table);
    request.onerror=request.onblocked=fail;
    request.onsuccess=()=>{
      const db=request.result;
      if(blocked) {db.close();return;}
      db.onversionchange=()=>db.close();
      resolve(db);
    };
  });
}

async function transaction(mode,run) {
  const db=await open();
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(table,mode);
      let result,error;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(error || new Error(failure));
      run(tx.objectStore(table),value=>{result=value;},why=>{error=new Error(why);tx.abort();});
    });
  } finally {db.close();}
}

function entry(raw) {
  if(raw===undefined) return null;
  const token=raw?.token;
  try {
    const campaign=assertCampaign(raw.data);
    if(typeof raw.label==='string' && raw.label.length<=40 && typeof token==='string')
      return {campaign,label:raw.label,token};
  } catch { /* Keep other slots accessible. */ }
  return {damaged:true,token};
}

export function readSlots() {
  return transaction('readonly',(store,done)=>{
    const rows=Array(SLOT_COUNT).fill(null);
    rows.forEach((_,index)=>{
      const request=store.get(index);
      request.onsuccess=()=>{rows[index]=entry(request.result);};
    });
    done(rows);
  });
}

// Check the displayed revision and replace it in one transaction. A player
// who left this menu open cannot overwrite another tab's later checkpoint.
export function updateSlot(index,previous,replacement) {
  if(!Number.isInteger(index) || index<0 || index>=SLOT_COUNT) throw new RangeError('Choose a save slot.');
  const next=replacement && {label:replacement.label.trim().slice(0,40),data:assertCampaign(replacement.campaign),
    token:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)};
  return transaction('readwrite',(store,done,abort)=>{
    const request=store.get(index);
    request.onsuccess=()=>{
      const current=request.result;
      if((current!==undefined)!==!!previous || current?.token!==previous?.token) return abort(stale);
      if(next) store.put(next,index);
      else store.delete(index);
      done(true);
    };
  });
}
