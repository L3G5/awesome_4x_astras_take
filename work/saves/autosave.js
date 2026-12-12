// Keep the exact serialized version a tab loaded or last saved. Never
// knowingly overwrite a newer turn from another tab. localStorage cannot
// provide an atomic compare-and-swap across simultaneous writers.
export const key='tide.campaign';
const unavailable='Autosave unavailable. Keep this turn in a slot or export a file.';
const changed='Another tab changed your autosave. Keep this turn in a slot or export a file.';
export function autosave(storage=()=>localStorage) {
  function read() {
    try {return storage().getItem(key);} catch {return undefined;}
  }
  let last=read(),warning='';
  function refresh() {
    const current=read();
    if(current===undefined) warning=unavailable;
    else if(current!==last) warning=changed;
    return warning;
  }
  function save(campaign,expected=last) {
    const current=read();
    try {
      const raw=JSON.stringify(campaign);
      if(current===undefined) warning=unavailable;
      else if(current!==expected && current!==raw) warning=changed;
      else {
        if(current!==raw) storage().setItem(key,raw);
        last=raw;
        warning='';
      }
    } catch {warning=unavailable;}
    return !warning;
  }
  return {read,save,refresh,get warning(){return warning;},get conflict(){return warning===changed;}};
}
