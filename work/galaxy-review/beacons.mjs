import assert from 'node:assert/strict'

// Try an economic victory through the same actions a player has in the UI.
export async function playBeacons({name,level,page,press,snap,locate,system}) {
  const available = async act => (await locate(act).count()) && await locate(act).isEnabled()
  const credits = () => page.locator('.resources .resource').first().evaluate(node=>({
    total:Number(node.querySelector('b').textContent),
    change:Number(node.querySelector('i').textContent.replace('−','-'))
  }))
  const choice = selector => page.locator('button:visible:enabled'+selector).first()
  const build = async (world,project)=>{
    await press('colonies')
    const entry=page.locator('dialog button[data-act="build/'+world+'"]')
    if (await entry.count()) {
      await press(entry)
      if (['colony','frigate'].includes(project)) await press('build/'+world+'/ships')
      const act='commission/'+world+'/'+project
      if (await available(act)) {
        await press(act)
        return true
      }
    }
    await press('close-panel')
    return false
  }
  await press('prospects')
  await press('jump/2/1')
  await press('settle/2')
  await press('settle-as/2/learning')
  await build(0,'colony')
  await build(1,'lab')
  const beacons=new Set()
  let battles=0, forecast
  for(let step=0;step<80;step++) {
    if (await page.locator('.win-paths:visible').count()) break
    if(await locate('simulate').count()) {
      console.log(name,++battles,await page.locator('#panel-title').innerText())
      await press('simulate')
      continue
    }
    if(await locate('after').count()) {
      await press('after')
      continue
    }
    const turn = Number((await page.locator('.turn-button small').innerText()).match(/\d+/)[0])
    if (forecast) {
      const {total}=await credits()
      console.log(name,turn,'previous balance and change',forecast,'new balance',total)
      assert.equal(total,forecast.total+forecast.change)
      forecast=null
    }
    if(await page.locator('.officer.marked').count()) {
      await press('rank')
      await press(choice('[data-act^="promote/"]'))
    }
    if(await page.locator('.nav-item.marked[data-act="research"]').count()) {
      await press('research')
      let key
      for (const candidate of ['physics','bios','forge','beacon','shield','drive','guilds','network']) {
        if (await available('study/'+candidate)) { key=candidate; break }
      }
      console.log(name,turn,'research',key || 'first available')
      if (key) await press('study/'+key)
      else await press(choice('[data-act^="study/"]'))
    }
    if(turn===4) {
      await press('home')
      await page.waitForTimeout(550)
      await press(system(2))
      await snap('second-ark')
      await press(choice('[data-act^="jump/"][data-act$="/2"]'))
      await press(choice('[data-act^="settle/"]'))
      await press(choice('[data-act^="settle-as/"][data-act$="/industry"]'))
      await build(0,'lab')
      await build(2,'lab')
      await snap('three-colonies')
    }
    if(turn===7 || turn===9) await build(0,'frigate')
    if(turn>=10 && beacons.size<3) {
      for(const id of [1,2,0]) {
        if(!beacons.has(id) && await build(id,'beacon')) {
          console.log(name,turn,'beacon commissioned at',id)
          beacons.add(id)
        }
      }
    }
    if([6,8,10,12,15,18,21].includes(turn)) {
      await press('diplomacy')
      for (const id of [2,1,3]) {
        if (!await available('diplomacy/'+id)) continue
        await press('diplomacy/'+id)
        for(const option of ['peace','trade','aid']) {
          const act='deal/'+id+'/'+option
          if (await available(act)) {
            console.log(name,turn,act)
            await press(act)
            break
          }
        }
      }
      await press('close-panel')
    }
    const directive=await page.locator('.directive').innerText()
    if (level==='calm' && directive.includes('Alignment · 1/5')) {
      // On this seed no other payments or income changes intervene here.
      forecast=await credits()
      await press('economy')
      await snap('beacon-cost')
      await press('close-panel')
    }
    if ([10,15,20].includes(turn) || directive.includes('Alignment')) {
      await snap('network-'+turn)
      await press('victory')
      await snap('network-rank-'+turn)
      console.log(name,turn,await page.locator('.win-paths article').nth(1).locator('h4').innerText())
      await press('close-panel')
    }
    await press('end-turn')
  }
  await page.locator('.win-paths:visible').waitFor()
  await snap('network-verdict')
  const verdict=await page.locator('.lead').innerText()
  console.log(name,battles,'encounters',verdict)
  await page.reload()
  await press('continue')
  await page.locator('.win-paths:visible').waitFor()
  assert.equal(await page.locator('.lead').innerText(),verdict)
  await snap('network-resume')
}
