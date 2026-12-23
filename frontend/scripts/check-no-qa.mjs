import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const roots = process.argv.slice(2);
if (!roots.length) throw new Error('Pass the standard local and web build directories.');

const privateContent = /arcane-qa-v1|Arcane QA Lab|\/api\/qa\/|\/api\/analytics-stage\/|data-qa-(?:revision|playback)|id="qa-root"|(?:showdown|account|about)-proposal-studio|button-family-studio|sp-proposal-[ab]\b|folio-c21\b/;
for (const root of roots) {
  const files = await readdir(root, { recursive: true, withFileTypes: true });
  if (!files.some(entry => entry.isFile() && entry.name === 'index.html')) {
    throw new Error('Compiled app not found: ' + root);
  }
  for (const entry of files) {
    if (entry.name === 'qa' || entry.name.startsWith('qa-') || entry.name === 'qa.html') {
      throw new Error('Private QA path found in a standard build: ' + join(entry.parentPath, entry.name));
    }
    if (!entry.isFile() || !/\.(js|css|html|map)$/i.test(entry.name)) continue;
    const path = join(entry.parentPath, entry.name);
    if (privateContent.test(await readFile(path, 'utf8'))) {
      throw new Error('Private QA code found in a standard build: ' + path);
    }
  }
  console.log('No QA entry, assets, or control code in ' + root);
}
