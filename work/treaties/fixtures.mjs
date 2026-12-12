import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {startAt,advance,reload,source} from './game.mjs'
const file=new URL('saves.json.gz',import.meta.url)
export function loadSaves() {
  const {saved}=JSON.parse(gunzipSync(readFileSync(file)))
  return Object.fromEntries(Object.entries(saved).map(([name,save])=>[name,reload(save)]))
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const state=(seed,turn,style='invest')=>startAt({seed:'SOUND-'+seed,style},turn)
  const saved={
    limited:state(1,17),
    capped:state(7,25,'voyage'),
    pivot:state(21,15),
    normal:state(24,23,'voyage'),
    truce:state(6,19),
    stable:state(10,19),
    immediate:state(8,18),
  }
  saved.lastChance=reload(saved.normal)
  advance(saved.lastChance)
  writeFileSync(file,gzipSync(JSON.stringify({source,saved})))
  console.log('Campaign saves validated',Object.keys(loadSaves()).length)
}
