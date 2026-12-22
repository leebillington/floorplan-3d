/* Syncs the web app (public/floorplan.html + public/vendor) into desktop/app,
 * which is what Electron loads and what electron-builder packages.
 * public/ stays the single source of truth for the app code.
 */
import { readFileSync, writeFileSync, cpSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const desktop = join(here, '..');
const src = join(desktop, '..', 'public');
const out = join(desktop, 'app');

mkdirSync(out, { recursive: true });
const page=readFileSync(join(src,'floorplan.html'),'utf8');
cpSync(join(src,'studio.js'),join(out,'studio.js'));
cpSync(join(desktop,'src','models.js'),join(out,'models.js'));
cpSync(join(desktop,'src','assistant.js'),join(out,'assistant.js'));
// Optional, user-provided room pack outside the repository. Never fetch reference images at runtime.
const pack=process.env.FLOORPLAN_STUDY_DIR;
let study='';
if(pack){
  const spec=JSON.parse(readFileSync(join(pack,'home.json'),'utf8'));
  cpSync(join(pack,'surfaces'),join(out,'surfaces'),{recursive:true});
  for(const file of ['craft.js','study.js','fit-study.mjs'])cpSync(join(desktop,'src',file),join(out,file));
  writeFileSync(join(out,'local-study.js'),'window.localStudy='+JSON.stringify(spec)+';');
  study='<script src="./local-study.js"></script><script type="module" src="./study.js"></script>';
}
writeFileSync(join(out,'index.html'),page.replace('if(window.importStudio && !DSK)', 'if(window.importStudio)').replace('</body>','<script type="module" src="./models.js"></script><script type="module" src="./assistant.js"></script>'+study+'</body>'));
if (existsSync(join(src, 'vendor'))){
  cpSync(join(src, 'vendor'), join(out, 'vendor'), { recursive: true });
} else {
  console.error('[sync] WARNING: public/vendor is missing — run the vendor step first!');
  process.exit(1);
}
console.log('[sync] copied floorplan.html -> app/index.html (+ vendor)');
