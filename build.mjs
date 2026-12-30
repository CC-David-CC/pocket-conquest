// Production ESM entry, stylesheet and assets all live under the same URL.
import {build} from 'esbuild';
import {cp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const root = fileURLToPath(new URL('.',import.meta.url));
const dir = resolve(root,'dist');
// This is the generated bundle. Do not carry obsolete hashed files into a release.
await rm(dir,{recursive:true,force:true});
await mkdir(dir,{recursive:true});
const pkg = JSON.parse(await readFile(resolve(root,'package.json'),'utf-8'));
const conquest = pkg.name === '@webos/pocket-conquest';
const options = {
  absWorkingDir:root, outdir:dir, bundle:true, format:'esm', target:'es2022',
  platform:'browser', legalComments:'eof', external:['./assets/*'], outExtension:{'.js':'.mjs'}
};
await build({...options, entryPoints:['index.mjs']});
if(conquest) await build({...options,entryPoints:['index.css']});
// Each app may mount alongside any of the others in the same document.
const sheet=resolve(dir,'index.css');
const shell=conquest?'pc-shell':pkg.name.endsWith('pocket-rally')?'pr-shell':'gd-shell';
await writeFile(sheet,(await readFile(sheet,'utf8')).replaceAll('.ks-cd','.ks-cd:where(.'+shell+')'));
await cp(resolve(root,'assets'),resolve(dir,'assets'),{recursive:true});
if (process.argv.includes('--demo')) {
  // Smoke-test with no account or network. The actual app uses the WebOS host.
  await writeFile(resolve(dir,'index.html'),`<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;display:flex;flex-direction:column;height:100dvh}</style>
<link rel="stylesheet" href="./index.css">
<script type="module">
import {mount} from './index.mjs';
const make=(tag,name='',text='')=>{const e=document.createElement(tag);e.className=name;e.textContent=text;return e};
const session={public:{kind:'anonymous',sub:'local'}};
const demo={signal:new AbortController().signal,session:()=>session,
 storage:{signedInSubject:()=>null,workspaceOwner:()=>'local'},
 ui:{make,confirm:async message=>confirm(message),textButton(label,act){
   const b=make('button','',label);b.onclick=act;return b;
 },appInput(label,value){const i=make('input');i.setAttribute('aria-label',label);i.value=value;return i;}}};
const app=mount(demo);document.body.append(app.element);
addEventListener('pagehide',()=>app.dispose(),{once:true});
</script>`);
}
