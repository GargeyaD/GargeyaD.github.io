// `npm start` runs this first: builds the editor UI once if editor/dist is missing (e.g. after a fresh git clone).
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
if (!fs.existsSync(new URL('../editor/dist/index.html', import.meta.url))) {
  console.log('Building the editor (first run only)…');
  const r = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { stdio: 'inherit', cwd: new URL('..', import.meta.url).pathname });
  if (r.status !== 0) { console.error('Editor build failed. Run "npm install" first.'); process.exit(1); }
}
