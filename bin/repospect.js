#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate } from '../src/generate.js';
import { openInBrowser } from '../src/open.js';
import { serveHtml, portForPath } from '../src/serve.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

const USAGE = `repospect v${pkg.version}

Usage:
  repospect [path]        Analyze a repository (default: current directory), write a
                          self-contained tour page to a temp file and open it in
                          your browser
  repospect --out <dir>   Write the page to <dir>/index.html instead of a temp file
  repospect --file        Open the raw file:// page instead of serving it on localhost
  repospect --no-source   Embed no file contents (summary only; smaller page)
  repospect --no-open     Don't open a browser (just print the path)
  repospect --version     Print version
  repospect --help        Show this help

The page is one self-contained file with no external assets; analysis is offline.
When you open it, it quietly checks localhost:11434. If a local Ollama server is
running, a Chat tab appears and can answer questions about the repo using a model
you pick (remembered per page URL in localStorage). The page is served on a
stable localhost port so Ollama trusts it without any configuration; --file
opens it from disk instead, which most Ollama installs block. The chat can list,
search and read a bounded snapshot of text files embedded in the page; --no-source
omits that snapshot. Nothing is written into the analyzed repository unless you
pass --out.`;

async function main(argv) {
  const args = [...argv];
  let target = '.';
  let outDir = null;
  let open = true;
  let serve = true;
  let includeSource = true;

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
    if (arg === '--file') { serve = false; continue; }
    if (arg === '--no-source') { includeSource = false; continue; }
    if (arg.startsWith('--out=')) { outDir = arg.slice('--out='.length); continue; }
    if (arg.startsWith('-')) { console.error(`repospect: unknown flag ${arg}\n\n${USAGE}`); return 2; }
    target = arg;
  }

  try {
    const { dest, analysis } = generate(target, { outDir, includeSource });
    console.log(`repospect: ${analysis.name} — ${analysis.totals.files} files, ${analysis.languages.length} languages`);
    console.log(`wrote ${dest}`);
    if (!open) return 0;
    if (serve) {
      const { url, server } = await serveHtml(dest, portForPath(target));
      console.log(`serving ${url} — press Ctrl+C to stop`);
      if (openInBrowser(url)) console.log('opened in your browser');
      else console.log(`could not open a browser — visit ${url}`);
      process.once('SIGINT', () => server.close(() => process.exit(0)));
      process.once('SIGTERM', () => server.close(() => process.exit(0)));
      return null; // the server keeps the process alive until Ctrl+C
    }
    if (openInBrowser(dest)) console.log('opened in your browser');
    else console.log(`could not open a browser — open the file yourself: ${dest}`);
    return 0;
  } catch (err) {
    console.error(`repospect: ${err.message}`);
    return 1;
  }
}

const code = await main(process.argv.slice(2));
if (code !== null) process.exit(code);
