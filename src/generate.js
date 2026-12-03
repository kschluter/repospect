import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { analyze } from './analyze.js';
import { renderHtml } from './render.js';

/**
 * Analyze `targetDir` and write a self-contained tour page to `index.html`.
 * Without `outDir`, the page goes into a fresh `mkdtemp` directory under the
 * OS temp dir (nothing is written into the analyzed repo); `outDir` writes
 * there instead. Returns the output path.
 */
export function generate(targetDir, { outDir, includeSource = true } = {}) {
  const absRoot = path.resolve(targetDir);
  if (!fs.existsSync(absRoot) || !fs.statSync(absRoot).isDirectory()) {
    throw new Error(`Not a directory: ${absRoot}`);
  }
  const analysis = analyze(absRoot, { includeSource });
  const html = renderHtml(analysis);
  const destDir = outDir
    ? path.resolve(outDir)
    : fs.mkdtempSync(path.join(os.tmpdir(), 'repospect-'));
  fs.mkdirSync(destDir, { recursive: true });
  const dest = path.join(destDir, 'index.html');
  fs.writeFileSync(dest, html, 'utf8');
  return { dest, analysis };
}
