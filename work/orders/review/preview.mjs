// Serve a single build, held in memory for the duration of the review.
// The listener is confined to loopback on an OS-assigned port.
import {createServer} from 'node:http';
import {readdirSync,readFileSync} from 'node:fs';
import {extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('../../../dist/',import.meta.url));
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2',
  '.wasm':'application/wasm','.svg':'image/svg+xml','.webp':'image/webp'};
const files=new Map();
for(const name of readdirSync(dir,{recursive:true})) {
  if (types[extname(name)]) files.set('/game/'+name,readFileSync(dir+name));
}
const index=files.get('/game/index.html');
const bundle=index.toString().match(/assets\/index-[\w-]+\.js/)[0];
const server=createServer((req,res)=>{
  const name=req.url==='/game/'?'/game/index.html':req.url;
  if (!files.has(name)) {res.writeHead(404);res.end();return;}
  res.writeHead(200,{'content-type':types[extname(name)]});
  res.end(files.get(name));
});
server.listen(0,'127.0.0.1',()=>{
  console.log(bundle,'GAME_URL=http://127.0.0.1:'+server.address().port+'/game/');
});
