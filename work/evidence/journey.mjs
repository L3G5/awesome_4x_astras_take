// Fresh profiles. Drive only visible controls, read the autosave for evidence.
// No game imports, injected saves, direct engine calls or storage writes.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {homedir} from 'node:os';
import {chromium} from 'playwright';

const root=process.env.GAME_URL||'http://127.0.0.1:4282/';
const local=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell';
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||(existsSync(local)?local:undefined)});
const out=new URL('dist/',import.meta.url);
mkdirSync(out,{recursive:true});

async function play(extra,phone) {
  const size=phone?'touch':'desktop';
  const name=size+(extra?'-alloy':'-growth');
  const viewport=phone?{width:390,height:844}:{width:1440,height:900};
  const p=await browser.newPage({viewport,hasTouch:phone,isMobile:phone});
  const actions=[],log=[],issues=[];
  p.setDefaultTimeout(5300);
  p.on('pageerror',err=>issues.push(err.message));
  p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url());});
  const act=k=>p.locator(`:is(dialog[open],body:not(:has(dialog[open])) main) [data-act="${k}"]:visible`).first();
  const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('tide.campaign')));
  let turn=0;
  async function click(...keys) {
    for(const k of keys) {
      const el=typeof k==='string'?act(k):k;
      actions.push([turn,typeof k==='string'?k:'select Wayfarer support']);
      if(phone)await el.tap();
      else await el.click();
    }
  }
  const snap=async label=>{
    await p.evaluate(()=>document.fonts.ready);
    await p.screenshot({path:new URL(name+'-'+label+'.png',out).pathname,animations:'disabled'});
  };
  const research=key=>click('research','study/'+key);
  const build=async(id,item,ship=false)=>{
    await click('colonies','build/'+id);
    if(ship)await click('build/'+id+'/ships');
    await click('commission/'+id+'/'+item,'close-panel');
  };
  const jobs=async(id,focus)=>{
    await click('colonies','jobs/'+id);
    await p.locator('#job-focus').selectOption(focus);
    actions.push([turn,'focus '+focus]);
    if(turn===9) await snap('tallis');
    await click('staff/'+id,'close-panel');
  };
  const travel=async(id,site)=>{
    await click('fleets','fleet/'+id,'menu','map-key','inspect/'+site,'jump/'+id+'/'+site);
  };
  const deal=(id,treaty)=>click('diplomacy','diplomacy/'+id,'deal/'+id+'/'+treaty,'close-panel');
  try {
    await p.goto(root);
    await act('new').waitFor();
    const buildNo=await p.locator('.build').innerText();
    assert.equal(await state(),null);
    await click('new','start');
    await act('end-turn').waitFor();
    for(let i=1;i<=40;i++){
      const s=await state(),f=s.factions[0],t=s.worlds[2];
      turn=s.turn;
      assert.equal(turn,i);
      console.log(name,turn,f.credits,f.ore,t.pop,f.alignment);
      log.push({turn,credits:f.credits,alloy:f.ore,science:f.science,tallis:t.pop,alignment:s.factions.map(o=>o.alignment)});
      if(s.victory)break;
      switch(turn) {
        case 1:
          await research('bios');
          await jobs(0,'growth');
          await click('prospects','jump/2/1','settle/2','settle-as/2/learning');
          await jobs(1,'growth');
          await click('rank','voyage','promise/0','close-panel');
          await travel(1,3);
          await click('support',p.locator('.support-check:has(input[value="3"])'),'support-preview','command-battle');
          await click('groups','pick-wing/1','set-selection','command/escort','unit/3');
          await snap('support');
          await click('battle-menu','finish-orders','run-confirm');
          await act('after').waitFor();
          console.log(name,'Seraph survivors',(await state()).report.ships.filter(u=>!u.side && u.hp>0).map(u=>u.name));
          await click('after','rank','voyage','appoint/2','rank','promote/medic');
          break;
        case 2:await build(0,'colony',true);await build(1,'lab');break;
        case 3:await travel(1,0);await travel(3,0);break;
        case 4:await research('physics');break;
        case 5:{
          const ark=s.fleets.find(team=>!team.owner && team.ships.some(u=>u.type==='colony'));
          await travel(ark.id,2);
          await click('settle/'+ark.id,'settle-as/'+ark.id+'/industry');
          await jobs(2,'growth');await build(0,'lab');await build(1,'mine');break;
        }
        case 6:await build(2,'mine');await research('forge');break;
        case 7:await build(0,'frigate',true);break;
        case 8:await build(2,'lab');await travel(3,1);await build(0,'frigate',true);await research('shield');break;
        case 9:
          if(extra)await jobs(2,'ore');
          await deal(1,'trade');await build(0,'frigate',true);await research('beacon');break;
        case 10:await travel(1,2);await build(2,'bastion');await deal(3,'trade');break;
        case 11:if(extra)await jobs(2,'growth');await build(1,'market');break;
        case 14:
          await research('drive');await click('rank','promote/embassy');
          await build(0,'beacon');await build(1,'beacon');break;
        case 15:await research('cruiser');break;
        case 16:await deal(2,'peace');break;
        case 17:await research('lances');await travel(1,0);break;
        case 18:await build(1,'bastion');break;
      }
      if(turn===15) {
        assert.equal(f.ore,extra?91:75);
        await click('colonies','build/2');
        await snap('last-beacon');
        assert.equal(await act('commission/2/beacon').isEnabled(),extra);
        await click('close-panel','close-panel');
      }
      if(turn===(extra?15:16))await build(2,'beacon');
      if(turn===19||turn===21){
        await click('victory');
        if(turn===21){
          if(!extra)writeFileSync(new URL(name+'-tie.json.gz',out),gzipSync(JSON.stringify(s)));
          assert.equal(await p.locator('.shared-finish').isVisible(),!extra);
        }
        await snap('race'+turn);await click('close-panel');
      }
      await click('end-turn');
      if((await state()).pending){
        await click('simulate','after');
      }
    }
    await act('title').waitFor();
    const final=await state();
    const report=await p.locator('.deciding-moment').innerText();
    const ending=await p.locator('.epilogue').innerText();
    console.log(name,report,ending);
    assert.deepEqual(final.victory,{reason:'Alignment',winner:extra?0:1,turn:extra?22:23});
    assert.ok(final.battles.every(b=>b.ourVictory));
    assert.equal(final.battles.length,2);
    assert.deepEqual(issues,[]);
    await snap('finish');
    const evidence={name,buildNo,viewport,log,actions,report,ending,battles:final.battles.map(b=>({turn:b.turn,site:b.name,won:b.ourVictory,delegated:b.delegated})),issues};
    writeFileSync(new URL(name+'.json',out),JSON.stringify(evidence,null,2)+'\n');
    return evidence;
  }catch(err){
    console.error({name,turn,actions:actions.slice(-6),issues},(await p.locator('body').innerText()).slice(-680));
    await snap('error');throw err;
  }finally{await p.close();}
}
try {
  const cases=process.argv.slice(2);
  for(const key of cases.length?cases:['desktop-alloy','desktop-growth','touch-alloy','touch-growth']){
    if(!/^(desktop|touch)-(alloy|growth)$/.test(key))throw Error('Unknown case');
    await play(key.endsWith('alloy'),key.startsWith('touch'));
  }
} finally {await browser.close();}
