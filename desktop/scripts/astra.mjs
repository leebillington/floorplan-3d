// Optional personal desktop runtime. Keep the offline build independent.
import {existsSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import './sync-app.mjs';

const [major,minor]=process.versions.node.split('.').map(Number);
if(major<22 || (major===22 && minor<12))throw Error('Install Node 22.12+ or Node 24 first.');
const desktop=fileURLToPath(new URL('../',import.meta.url));
const revision='0a36fefeb913055c8c7a1a29b63d82b96b2e841a';
const dir=join(desktop,'local-chatgpt-0a36fefeb9');
const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8'}).trim();
const npm=(...args)=>execFileSync(process.execPath,[process.env.npm_execpath,...args],{cwd:dir,stdio:'inherit'});
const ready=join(dir,'.built-'+process.platform+'-'+process.arch);
if(!existsSync(dir)){
  execFileSync('git',['init',dir],{stdio:'inherit'});
}
if(!existsSync(ready)){
  git('fetch','--depth=1','https://github.com/openai/sign-in-with-chatgpt-devkit.git',revision);
  git('checkout','--detach',revision);
  npm('ci','--no-audit','--no-fund');
  npm('run','build','-w','@siwc/local');
  writeFileSync(ready,revision);
}
if(git('rev-parse','HEAD')!==revision)throw Error('Unexpected ChatGPT DevKit revision.');
const {enableVision}=await import('./vision.mjs');
enableVision(join(dir,'packages/local/dist/responses.js'));
// Use the modern Electron pinned by the DevKit lockfile (the legacy app embeds Node 20).
const require=createRequire(join(dir,'examples/paste-perfect/package.json'));
const electron=require('electron');
execFileSync(electron,[desktop,'--floorplan-astra'],{cwd:desktop,stdio:'inherit'});
