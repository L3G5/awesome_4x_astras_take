// Pack the exact production assets into a single document. Keep its bytes
// out of the normal online loading path, including the two replay engines.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { zipSync } from 'fflate';
import { HELM_VERSION } from '../work/helm/helm.js';

const dir=resolve(process.argv[2]||'dist');
const load=file=>readFileSync(join(dir,file));
const text=file=>load(file).toString('utf8');
const info=JSON.parse(text('build-info.json'));
const website=new URL(process.env.ASTERION_SITE || 'https://l3g5.github.io/awesome_4x_astras_take/');
assert.equal(website.protocol,'https:');
let html=text('index.html');
const stylesheet=html.match(/<link rel="stylesheet"[^>]+?href="([^"]+)"[^>]*>/);
const script=html.match(/<script type="module"[^>]+?src="([^"]+)"[^>]*><\/script>/);
assert.ok(stylesheet && script,'Expected Vite to emit one entry and one stylesheet');
const js=text(script[1]);
assert.doesNotMatch(js,/<\/script/i);
const css=text(stylesheet[1]);
assert.doesNotMatch(css,/<\/style/i);
const types={'.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'};
const data=file=>{
  const type=types[extname(file)];
  assert.ok(type,'Unexpected asset '+file);
  return 'data:'+type+';base64,'+load(file).toString('base64');
};
const extras=[
  `<meta name="asterion-version" content="${info.version}">`,
  `<meta name="asterion-build" content="${info.commit}">`,
  `<meta id="portable-source" name="asterion-online" content="${website.href}">`,
];
const embed=(name,bytes)=>extras.push(`<script type="application/octet-stream" id="${name}">${bytes}</script>`);
for(const name of ['worlds','ships']) embed('sheet-'+name,data('art/'+name+'.webp'));
const assets=readdirSync(join(dir,'assets'));
for(let i=1;i<=HELM_VERSION;i++){
  const stem=i===HELM_VERSION?'helm':'legacy-v'+i;
  const files=assets.filter(f=>f.startsWith(stem+'-') && f.endsWith('.wasm'));
  assert.equal(files.length,1,'Expected one build of '+stem);
  const file=files[0];
  assert.ok(js.includes(file));
  const bytes=load('assets/'+file);
  assert.ok(WebAssembly.validate(bytes));
  embed('embedded-helm-'+i,bytes.toString('base64'));
}

// Source art already in the document also feeds the canvas sprite cache.
const bundled=css.replace(/url\(([^)]+)\)/g,(_,url)=>{
  const file=join(dirname(stylesheet[1]),url.replaceAll('"','').replaceAll("'",'')).replaceAll('\\','/');
  if(file==='art/worlds.webp') return 'var(--sheet-worlds)';
  if(file==='art/ships.webp') return 'var(--sheet-ships)';
  return 'url('+data(file)+')';
});
const licenses=readdirSync(join(dir,'licenses')).sort().map(name=>text('licenses/'+name)).join('\n\n');
extras.push('<template id="font-licenses">'+licenses.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template>');
html=html.replace('./crest.svg',data('crest.svg'))
  .replace(/<link rel="preload"[^>]*>/g,'')
  .replace(stylesheet[0],()=>'<style>'+bundled+'</style>')
  .replace(script[0],()=>extras.join('\n')+'\n<script type="module">'+js+'</script>');
assert.doesNotMatch(html,/<(?:script|link)\b[^>]*?\s(?:href|src)="(?!data:)/i);
// Every font and sprite in this release must also work without a network.
// Missing references can otherwise pass a test that takes a different route.
const embeddedFiles=['crest.svg',
  ...readdirSync(join(dir,'art')).filter(f=>f.endsWith('.webp')).map(f=>'art/'+f),
  ...assets.filter(f=>f.endsWith('.woff2')).map(f=>'assets/'+f),
];
for (const file of embeddedFiles) {
  assert.ok(html.includes(data(file)),file+' is missing from the PC edition');
}
const contents=Buffer.from(html);
const archive=zipSync({'Asterion.html':contents},{level:6,mtime:new Date(2020,0,1)});
writeFileSync(join(dir,'Asterion.zip'),archive);
console.log(`PC edition v${info.version} · ${contents.length} bytes · ${archive.length} zipped`);
