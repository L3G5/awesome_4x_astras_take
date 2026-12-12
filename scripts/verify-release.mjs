import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';

const release = process.env.GITHUB_SHA || execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const root = process.env.GAME_URL || 'https://l3g5.github.io/awesome_4x_astras_take/';
const expected = JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
const read = async path=>{
  const url = new URL(path,root);
  url.searchParams.set('release',release);
  const res = await fetch(url,{signal:AbortSignal.timeout(10000)});
  if (!res.ok) throw new Error(url.href+' returned '+res.status);
  return res;
};
for (let attempt=0;attempt<12;attempt++) {
  try {
    const info = await (await read('build-info.json')).json();
    assert.equal(info.commit,release);
    assert.equal(info.version,expected);
    const home = await (await read('./')).text();
    const script = home.match(/<script[^>]* src="([^"]+)"/)?.[1];
    assert.ok(script?.startsWith('./assets/'));
    const js = await (await read(script)).text();
    const film=await read('Seraph.mp4');
    assert.match(film.headers.get('content-type')||'',/^video\/mp4/);
    const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
    assert.equal(digest(Buffer.from(await film.arrayBuffer())),digest(await readFile(new URL('../public/Seraph.mp4',import.meta.url))));
    console.log('First turn video matches the release');
    const archive=unzipSync(new Uint8Array(await (await read('Asterion.zip')).arrayBuffer()));
    assert.deepEqual(Object.keys(archive),['Asterion.html']);
    const document=Buffer.from(archive['Asterion.html']).toString('utf8');
    assert.ok(document.includes(`name="asterion-build" content="${release}"`),'PC edition commit');
    assert.ok(document.includes(`name="asterion-version" content="${expected}"`),'PC edition version');
    for(const name of ['helm','legacy-v1','legacy-v2']) {
      const wasm=js.match(new RegExp(name+'-[A-Za-z0-9_-]+[.]wasm'))?.[0];
      assert.ok(wasm,name+' file reference');
      const response=await read('./assets/'+wasm);
      const buffer=await response.arrayBuffer();
      assert.ok(WebAssembly.validate(buffer));
      assert.deepEqual(Buffer.from(buffer),await readFile(new URL('../work/helm/'+name+'.wasm',import.meta.url)));
      assert.ok(document.includes(Buffer.from(buffer).toString('base64')),name+' bytes in PC edition');
      console.log(`${name} verified online and offline · ${buffer.byteLength} bytes`);
    }
    console.log(`${root} verified v${expected} at ${release}. Entry ${script}.`);
    break;
  } catch (error) {
    if (attempt===11) throw error;
    console.log('Waiting for the public deployment.',error.message.slice(0,180));
    await wait(5000);
  }
}
