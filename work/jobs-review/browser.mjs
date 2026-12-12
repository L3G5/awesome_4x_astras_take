import {chromium} from '@playwright/test'
import {preview} from 'vite'
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const storage=new URL(process.argv.includes('--v11')?'.cache/v11/':process.argv.includes('--recheck')?'.cache/recheck/':'.cache/',import.meta.url)
export const cache=file=>fileURLToPath(new URL(file,storage))
export const save=(file,rows)=>writeFileSync(cache(file+'.json'),JSON.stringify(rows,null,2)+'\n')
export const build=JSON.parse(readFileSync(cache('stamp.json')))
const port=5387
const url='http://127.0.0.1:'+port+'/'
async function launch() {
  const config={executablePath:process.env.CHROMIUM_PATH}
  try {return await chromium.launch(config)}
  catch(error) {
    if(config.executablePath||!error.message.includes("Executable doesn't exist")) throw error
    const cache=resolve(chromium.executablePath(),'../../..')
    const shell=readdirSync(cache).find(k=>k.startsWith('chromium_headless_shell-'))
    if(!shell) throw error
    return chromium.launch({executablePath:join(cache,shell,'chrome-headless-shell-linux64','chrome-headless-shell')})
  }
}
export async function test(callback) {
  const server=await preview({configFile:false,root:cache('game'),cacheDir:'.vite',preview:{port,host:'127.0.0.1',strictPort:true},logLevel:'error'})
  mkdirSync(cache('tmp'),{recursive:true})
  process.env.TMPDIR=cache('tmp')
  let browser
  try {
    browser=await launch()
    console.log(build,browser.version())
    const open=async(width=1366,height=768,extras={})=>{
      const mobile=width<900
      const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,...extras})
      page.setDefaultTimeout(3600)
      page.on('pageerror',error=>{console.error(error.message);process.exitCode=1})
      await page.goto(url)
      await act(page,'new').waitFor()
      await page.evaluate(()=>document.fonts.ready)
      return page
    }
    await callback(open,browser.version())
  } finally {await browser?.close();await server.close()}
}
export const act=(p,k)=>p.locator(':is(dialog[open],body:not(:has(dialog[open])) main) [data-act="'+k+'"]:visible').first()
export const state=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('tide.campaign')))
export const snap=(p,name)=>p.screenshot({path:cache(name+'.png')})
export async function point(p,...keys) {
  for(const k of keys){
    const el=typeof k==='string'?act(p,k):k
    if(p.viewportSize().width<900)await el.tap()
    else await el.click()
  }
}
