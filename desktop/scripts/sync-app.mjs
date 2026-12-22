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
writeFileSync(join(out,'index.html'),page.replace('if(window.importStudio && !DSK)', 'if(window.importStudio)').replace('</body>','<script type="module" src="./models.js"></script><script type="module" src="./assistant.js"></script></body>'));
if (existsSync(join(src, 'vendor'))){
  cpSync(join(src, 'vendor'), join(out, 'vendor'), { recursive: true });
} else {
  console.error('[sync] WARNING: public/vendor is missing — run the vendor step first!');
  process.exit(1);
}
console.log('[sync] copied floorplan.html -> app/index.html (+ vendor)');
