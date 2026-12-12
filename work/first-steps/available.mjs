// Run inside a newly opened Research dialog. This script is only for the browser trial.
export function available(){
  const dialog=document.querySelector('dialog[open]')
  const tree=dialog.querySelector('.tech-tree')
  if(!tree.querySelector('.tech-item:not(:disabled)'))return
  const toggle=document.createElement('button')
  toggle.className='btn small ghost pick-view'
  dialog.querySelector('.research-summary').append(toggle)
  const hint=dialog.querySelector('.research-summary .muted')
  const original=hint.textContent
  function flip(){
    const quick=tree.classList.toggle('quick')
    toggle.textContent=quick?'Full tree':'Available'
    hint.textContent=quick?'Switch freely. Stored science carries over.':original
    dialog.querySelector('.panel-content').scrollTop=0
  }
  toggle.addEventListener('click',flip)
  flip()
}
