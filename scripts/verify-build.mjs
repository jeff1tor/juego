import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function walkJsFiles(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkJsFiles(full, list);
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
      list.push(full);
    }
  }
  return list;
}

const jsFiles = [
  ...walkJsFiles(path.join(rootDir, 'js')),
  path.join(rootDir, 'server.js')
];

let errors = 0;

for (const file of jsFiles) {
  const src = fs.readFileSync(file, 'utf8');
  try {
    // Parse as ES Module syntax via SourceTextModule if available, or check relative import targets
    if (typeof vm.SourceTextModule === 'function') {
      new vm.SourceTextModule(src, { identifier: file });
    }
  } catch (err) {
    console.error(`[SYNTAX ERROR] ${file}: ${err.message}`);
    errors++;
  }

  // Verify every relative import resolves on disk!
  const importRegex = /from\s+['"]([^'"]+)['"]/g;
  let match;
  while ((match = importRegex.exec(src)) !== null) {
    const spec = match[1];
    if (spec.startsWith('.')) {
      const resolved = path.resolve(path.dirname(file), spec);
      if (!fs.existsSync(resolved)) {
        console.error(`[MISSING IMPORT] ${file} -> ${spec} (${resolved})`);
        errors++;
      }
    } else if (spec === 'three') {
      const threeFile = path.join(rootDir, 'vendor/three/build/three.module.js');
      if (!fs.existsSync(threeFile)) {
        console.error(`[MISSING VENDOR] ${threeFile}`);
        errors++;
      }
    } else if (spec.startsWith('three/addons/')) {
      const sub = spec.replace('three/addons/', '');
      const addonFile = path.join(rootDir, 'vendor/three/examples/jsm', sub);
      if (!fs.existsSync(addonFile)) {
        console.error(`[MISSING ADDON] ${addonFile}`);
        errors++;
      }
    }
  }
}

// Check all getElementById(...) references in JS exist in index.html!
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const htmlIds = new Set();
const idRegex = /\bid=["']([^"']+)["']/g;
let idMatch;
while ((idMatch = idRegex.exec(indexHtml)) !== null) {
  htmlIds.add(idMatch[1]);
}

for (const file of walkJsFiles(path.join(rootDir, 'js'))) {
  const src = fs.readFileSync(file, 'utf8');
  const getIdRegex = /getElementById\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = getIdRegex.exec(src)) !== null) {
    if (!htmlIds.has(m[1])) {
      console.error(`[MISSING DOM ID] #${m[1]} referenced in ${path.relative(rootDir, file)} not found in index.html`);
      errors++;
    }
  }
}

if (errors > 0) {
  console.error(`Verification failed with ${errors} error(s).`);
  process.exit(1);
}

console.log(`✅ Production build check passed: ${jsFiles.length} JS modules, ${htmlIds.size} DOM IDs, and all Three.js vendor imports verified cleanly.`);
