import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, '..');
const distDir = path.join(webRoot, 'dist');

const checks = [
  { file: path.join(webRoot, 'src/wasm/spirits_core.wasm'), minBytes: 20_000, label: 'Source Wasm binary' },
  { file: path.join(webRoot, 'src/wasm/spirits_core.js'), minBytes: 5_000, label: 'Source Wasm glue JS' },
  { file: path.join(webRoot, 'public/fonts/BopomofoSubset.json'), minBytes: 5_000, label: '3D Bopomofo typeface JSON' },
  { file: path.join(webRoot, 'public/favicon.svg'), minBytes: 300, label: 'Source SVG favicon' },
  { file: path.join(distDir, 'index.html'), minBytes: 300, label: 'Built dist/index.html' },
  { file: path.join(distDir, 'favicon.svg'), minBytes: 300, label: 'Built dist/favicon.svg' },
  { file: path.join(distDir, '_headers'), minBytes: 100, label: 'Cloudflare Pages _headers' },
  { file: path.join(distDir, 'fonts/BopomofoSubset.json'), minBytes: 5_000, label: 'Built dist/fonts/BopomofoSubset.json' },
];

let ok = true;
for (const c of checks) {
  if (!fs.existsSync(c.file)) {
    console.error(`[FAIL] Missing ${c.label}: ${c.file}`);
    ok = false;
    continue;
  }
  const size = fs.statSync(c.file).size;
  if (size < c.minBytes) {
    console.error(`[FAIL] ${c.label} too small (${size} bytes < ${c.minBytes})`);
    ok = false;
  } else {
    console.log(`[PASS] ${c.label} (${size.toLocaleString()} bytes)`);
  }
}

// 確認 dist/assets 裡確實打包了 .wasm 檔案
const assetsDir = path.join(distDir, 'assets');
const wasmFiles = fs.existsSync(assetsDir)
  ? fs.readdirSync(assetsDir).filter((f) => f.endsWith('.wasm'))
  : [];

if (wasmFiles.length === 0) {
  console.error('[FAIL] No .wasm binary found inside web/dist/assets/');
  ok = false;
} else {
  for (const wf of wasmFiles) {
    const sz = fs.statSync(path.join(assetsDir, wf)).size;
    console.log(`[PASS] Bundled Wasm asset: dist/assets/${wf} (${sz.toLocaleString()} bytes)`);
  }
}

// 品牌一致性與文化去宗教化紅線稽核
const builtHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
if (!builtHtml.includes('<title>山靈印：百岳注音錄</title>')) {
  console.error('[FAIL] Brand title mismatch in dist/index.html (expected "<title>山靈印：百岳注音錄</title>")');
  ok = false;
} else {
  console.log('[PASS] Brand title consistency: <title>山靈印：百岳注音錄</title>');
}

const forbiddenTerms = ['祭壇', '咒語', '咒印', '神蹟', 'AltarPuzzle'];
const scanDir = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'wasm') scanDir(full);
    } else if (/\.(ts|html|css)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      for (const term of forbiddenTerms) {
        if (content.includes(term)) {
          console.error(`[FAIL] Forbidden legacy term "${term}" found in ${full}`);
          ok = false;
        }
      }
    }
  }
};
scanDir(path.join(webRoot, 'src'));
if (ok) {
  console.log('[PASS] Brand & cultural terminology redline audit (0 legacy terms)');
}

if (!ok) {
  process.exit(1);
}
console.log('[ALL STATIC ASSET INTEGRITY CHECKS PASSED]');
