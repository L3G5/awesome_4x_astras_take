export async function keyboard({battle,hit,action,out,state,screen}) {
  const p = await battle(1280,720,false);
  const key = k=>p.keyboard.press(k);
  const trace = [];
  p.on('console',e=>{ if (e.text().startsWith('review:')) trace.push(e.text().slice(7)); });
  await p.evaluate(() => {
    for (const type of ['keydown','keyup','cancel','close']) {
      document.addEventListener(type,event=>{
        if (event.key && event.key !== 'Escape') return;
        queueMicrotask(()=>console.log('review:'+type+
          ' '+event.target.nodeName+' defaultPrevented='+event.defaultPrevented+
          ' panel='+(document.querySelector('#panel-title')?.innerText || 'none')));
      },true);
    }
  });
  await key('Escape');
  await p.waitForTimeout(140);
  out('escape-state',await state(p));
  out('escape-trace',trace);
  if (await p.locator('dialog[open]').count()) await hit(p,'close-panel');
  await hit(p,'command/move');
  await key('Escape');
  out('abort-target',await state(p));
  await hit(p,'unit/1');
  await action(p,'command/hold').focus();
  await key('Space');
  out('focused-hold-space',await state(p));
  if ((await state(p)).pause === 'Pause battle [Space]') await key('Space');
  await action(p,'command/hold').focus();
  await key('Enter');
  out('focused-hold-enter',await state(p));
  await key('a');
  await key('1');
  await key('Control+6');
  await key('2');
  await key('6');
  out('custom-recall',await state(p));
  await key('m');
  await key('ArrowUp');
  await key('Enter');
  out('keyboard-placement',await state(p));
  out('keyboard-targets', await p.evaluate(()=>({
    board:document.querySelector('#battle-board').tabIndex,
    shortcuts:Array.from(document.querySelectorAll('.battle-command')).map(b=>[b.innerText,b.getAttribute('aria-keyshortcuts')]),
    name:document.activeElement.dataset.act,
    groupButtons:Array.from(document.querySelectorAll('.wing')).map(b=>b.innerText),
    enemyButtons:document.querySelectorAll('[data-act^="enemy/"]').length,
  })));
  await hit(p,'unit/1');
  out('ability-access',await action(p,'ability').ariaSnapshot());
  out('formation-access',await action(p,'formation').ariaSnapshot());
  await hit(p,'ability');
  out('cooldown-access',await action(p,'ability').ariaSnapshot());
  await hit(p,'pause');
  await key('Escape');
  await p.waitForTimeout(140);
  out('escape-running',await state(p));
  out('escape-all',trace);
  await screen(p,'keyboard');
  await p.close();
}
