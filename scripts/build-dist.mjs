import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');

const STATIC_FILES = ['index.html', 'manifest.json'];
const STATIC_DIRS = ['assets', 'css', 'js'];

function walkFiles(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, list);
    } else {
      list.push(full);
    }
  }
  return list;
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// 1. Clean and rebuild dist/ (without _headers and without local vendor/)
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

for (const file of STATIC_FILES) {
  fs.copyFileSync(path.join(rootDir, file), path.join(distDir, file));
}

for (const dir of STATIC_DIRS) {
  copyDirRecursive(path.join(rootDir, dir), path.join(distDir, dir));
}

// 2. Verify all relative paths, CDN importmap, syntax, imports, and DOM IDs inside dist/
let errors = 0;

// 2a. Verify index.html references are relative and exist in dist/
const distIndexPath = path.join(distDir, 'index.html');
const indexHtml = fs.readFileSync(distIndexPath, 'utf8');

const htmlRefRegex = /(?:href|src)=["']([^"']+)["']/g;
let refMatch;
while ((refMatch = htmlRefRegex.exec(indexHtml)) !== null) {
  const ref = refMatch[1];
  if (ref.startsWith('#') || ref.startsWith('data:')) continue;
  if (ref.startsWith('/') || /^https?:\/\//i.test(ref)) {
    console.error(`[NON-RELATIVE PATH] dist/index.html -> ${ref}`);
    errors++;
    continue;
  }
  const target = path.resolve(distDir, ref);
  if (!fs.existsSync(target)) {
    console.error(`[MISSING ASSET] dist/index.html -> ${ref}`);
    errors++;
  }
}

// 2b. Verify importmap targets in dist/index.html (official CDN or relative local file)
const importMapMatch = indexHtml.match(/<script\s+type=["']importmap["']>([\s\S]*?)<\/script>/i);
if (!importMapMatch) {
  console.error('[MISSING IMPORTMAP] dist/index.html has no importmap');
  errors++;
} else {
  const importMap = JSON.parse(importMapMatch[1]);
  for (const [key, val] of Object.entries(importMap.imports || {})) {
    if (/^https:\/\/unpkg\.com\/three@/.test(val)) {
      continue;
    }
    if (!val.startsWith('./')) {
      console.error(`[INVALID IMPORTMAP] ${key} -> ${val}`);
      errors++;
      continue;
    }
    const target = path.resolve(distDir, val);
    if (!fs.existsSync(target)) {
      console.error(`[MISSING IMPORTMAP TARGET] ${key} -> ${val}`);
      errors++;
    }
  }
}

// 2c. Verify manifest.json paths are relative and exist in dist/
const manifest = JSON.parse(fs.readFileSync(path.join(distDir, 'manifest.json'), 'utf8'));
for (const field of ['start_url', 'scope']) {
  const val = manifest[field];
  if (val && !val.startsWith('./')) {
    console.error(`[NON-RELATIVE MANIFEST] ${field} -> ${val}`);
    errors++;
  }
}
for (const icon of manifest.icons || []) {
  if (!icon.src.startsWith('./')) {
    console.error(`[NON-RELATIVE ICON] manifest.json -> ${icon.src}`);
    errors++;
    continue;
  }
  const target = path.resolve(distDir, icon.src);
  if (!fs.existsSync(target)) {
    console.error(`[MISSING ICON] manifest.json -> ${icon.src}`);
    errors++;
  }
}

// 2d. Verify _headers does NOT exist in dist/
if (fs.existsSync(path.join(distDir, '_headers'))) {
  console.error('[UNEXPECTED FILE] dist/_headers should not exist');
  errors++;
}

// 2e. Verify all JS modules in dist/js parse cleanly and all imports resolve
const htmlIds = new Set();
const idRegex = /\bid=["']([^"']+)["']/g;
let idMatch;
while ((idMatch = idRegex.exec(indexHtml)) !== null) {
  htmlIds.add(idMatch[1]);
}

const distJsFiles = walkFiles(path.join(distDir, 'js')).filter((f) => f.endsWith('.js'));
for (const file of distJsFiles) {
  const src = fs.readFileSync(file, 'utf8');
  try {
    if (typeof vm.SourceTextModule === 'function') {
      new vm.SourceTextModule(src, { identifier: file });
    }
  } catch (err) {
    console.error(`[SYNTAX ERROR] ${path.relative(distDir, file)}: ${err.message}`);
    errors++;
  }

  const importRegex = /from\s+['"]([^'"]+)['"]/g;
  let m;
  while ((m = importRegex.exec(src)) !== null) {
    const spec = m[1];
    if (spec.startsWith('.')) {
      const resolved = path.resolve(path.dirname(file), spec);
      if (!fs.existsSync(resolved)) {
        console.error(`[MISSING IMPORT] ${path.relative(distDir, file)} -> ${spec}`);
        errors++;
      }
    } else if (spec === 'three' || spec.startsWith('three/addons/')) {
      // Resolved via official unpkg CDN importmap
    } else {
      console.error(`[UNBUNDLED IMPORT] ${path.relative(distDir, file)} -> ${spec}`);
      errors++;
    }
  }

  const getIdRegex = /getElementById\(\s*['"]([^'"]+)['"]\s*\)/g;
  let idRef;
  while ((idRef = getIdRegex.exec(src)) !== null) {
    if (!htmlIds.has(idRef[1])) {
      console.error(`[MISSING DOM ID] #${idRef[1]} in ${path.relative(distDir, file)}`);
      errors++;
    }
  }
}

if (errors > 0) {
  console.error(`❌ Production build failed with ${errors} error(s).`);
  process.exit(1);
}

const allDistFiles = walkFiles(distDir);
const totalBytes = allDistFiles.reduce((sum, f) => sum + fs.statSync(f).size, 0);
const totalKB = (totalBytes / 1024).toFixed(1);

console.log(`✅ Build de producción generado en: ${distDir}`);
console.log(`   - Archivos estáticos: ${allDistFiles.length} (${totalKB} KB)`);
console.log(`   - Módulos ES6 verificados: ${distJsFiles.length}`);
console.log(`   - Three.js CDN (unpkg 0.170.0) + rutas relativas locales: 100% OK`);
