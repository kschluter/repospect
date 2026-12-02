#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate } from '../src/generate.js';
import { openInBrowser } from '../src/open.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

const USAGE = `repospect v${pkg.version}

Usage:
  repospect [path]        Analyze a repository (default: current directory), write a
                          self-contained tour page to a temp file and open it in
                          your browser
  repospect --out <dir>   Write the page to <dir>/index.html instead of a temp file
  repospect --no-open     Don't open a browser (just print the path)
  repospect --version     Print version
  repospect --help        Show this help

The page is fully self-contained: no network, no external assets. Nothing is
written into the analyzed repository unless you pass --out.`;

function main(argv) {
  const args = [...argv];
  let target = '.';
  let outDir = null;
  let open = true;

  while (args.length) {
    const arg = args.shift();
    if (arg === '--help' || arg === '-h') { console.log(USAGE); return 0; }
    if (arg === '--version' || arg === '-v') { console.log(pkg.version); return 0; }
    if (arg === '--out') {
      outDir = args.shift();
      if (!outDir) { console.error('repospect: --out requires a directory'); return 2; }
      continue;
    }
    if (arg === '--no-open') { open = false; continue; }
    if (arg.startsWith('--out=')) { outDir = arg.slice('--out='.length); continue; }
    if (arg.startsWith('-')) { console.error(`repospect: unknown flag ${arg}\n\n${USAGE}`); return 2; }
    target = arg;
  }

  try {
    const { dest, analysis } = generate(target, { outDir });
    console.log(`repospect: ${analysis.name} — ${analysis.totals.files} files, ${analysis.languages.length} languages`);
    console.log(`wrote ${dest}`);
    if (open && openInBrowser(dest)) console.log('opened in your browser');
    else if (open) console.log(`could not open a browser — open the file yourself: ${dest}`);
    return 0;
  } catch (err) {
    console.error(`repospect: ${err.message}`);
    return 1;
  }
}

process.exit(main(process.argv.slice(2)));
