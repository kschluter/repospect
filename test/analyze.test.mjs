import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { analyze } from '../src/analyze.js';
import { renderHtml } from '../src/render.js';
import { generate } from '../src/generate.js';
import { renderMarkdown } from '../src/markdown.js';

let fixture;

before(() => {
  fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'repospect-test-'));
  fs.writeFileSync(path.join(fixture, 'package.json'), JSON.stringify({
    name: 'fixture-app',
    version: '1.2.3',
    description: 'A fixture project & <its> test',
    scripts: { test: 'node --test', dev: 'vite' },
    dependencies: { react: '^19.0.0' },
  }));
  fs.writeFileSync(path.join(fixture, 'README.md'), '# Fixture\n\nDoes things.\n\n```js\nconst x = 1 < 2;\n```\n');
  fs.mkdirSync(path.join(fixture, 'src'));
  fs.writeFileSync(path.join(fixture, 'src', 'index.ts'), 'export const x: number = 1;\n'.repeat(20));
  fs.writeFileSync(path.join(fixture, 'src', 'util.ts'), 'export const y = 2;\n');
  fs.mkdirSync(path.join(fixture, 'node_modules', 'junk'), { recursive: true });
  fs.writeFileSync(path.join(fixture, 'node_modules', 'junk', 'index.js'), 'should not count\n');
});

after(() => {
  fs.rmSync(fixture, { recursive: true, force: true });
});

test('analyze counts files and ignores node_modules', () => {
  const a = analyze(fixture);
  assert.equal(a.name, 'fixture-app');
  assert.equal(a.description, 'A fixture project & <its> test');
  const paths = a.files.map((f) => f.path);
  assert.ok(paths.includes('src/index.ts'));
  assert.ok(!paths.some((p) => p.startsWith('node_modules/')));
});

test('analyze detects languages and manifests', () => {
  const a = analyze(fixture);
  const ts = a.languages.find((l) => l.name === 'TypeScript');
  assert.ok(ts, 'TypeScript detected');
  assert.equal(a.manifests.node.name, 'fixture-app');
  assert.deepEqual(Object.keys(a.manifests.node.scripts), ['test', 'dev']);
  assert.equal(a.readme?.path, 'README.md');
  assert.ok(a.totals.lines > 0);
});

test('render escapes HTML from the analyzed repo', () => {
  const a = analyze(fixture);
  const html = renderHtml(a);
  assert.ok(!html.includes('<its>'), 'raw HTML from description must not appear');
  assert.ok(html.includes('&lt;its&gt;'));
});

test('README markdown cannot inject raw HTML', () => {
  const out = renderMarkdown('# Hi\n\n<script>alert(1)</script>\n');
  assert.ok(!out.includes('<script>'));
  assert.ok(out.includes('&lt;script&gt;'));
});

test('generate writes to outDir when given', () => {
  const dir = path.join(fixture, 'out');
  const { dest } = generate(fixture, { outDir: dir });
  assert.equal(dest, path.join(dir, 'index.html'));
  assert.ok(fs.existsSync(dest));
});

test('generate writes a self-contained index.html to a temp dir by default', () => {
  const { dest } = generate(fixture);
  assert.equal(path.basename(dest), 'index.html');
  assert.ok(dest.startsWith(os.tmpdir()), 'default output goes to the OS temp dir, not the analyzed repo');
  assert.ok(!dest.startsWith(fixture), 'default output must not write into the analyzed repo');
});

test('generated page is a self-contained index.html', () => {
  const { dest } = generate(fixture);
  const html = fs.readFileSync(dest, 'utf8');
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /fixture-app/);
  assert.ok(!html.includes('https://cdn'), 'must not load external assets');
  assert.ok(!/<script[^>]+src=/.test(html), 'no external scripts');
  assert.ok(!/<link[^>]+href=/.test(html), 'no external stylesheets');
});
