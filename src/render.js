import { escapeHtml } from './markdown.js';
import { renderMarkdown } from './markdown.js';

const TOOL_VERSION = '0.1.1';
const MAX_EMBEDDED_FILES = 5000;

function fmtBytes(n) {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
}

function fmtInt(n) {
  return n == null ? '—' : Number(n).toLocaleString('en-US');
}

function embedJson(value) {
  // Safe to embed in a <script> tag: neutralize any "</script" inside the JSON.
  return JSON.stringify(value).replaceAll('</', '<\\/');
}

function section(id, title, body) {
  return `<section id="${id}" class="panel"><h2>${escapeHtml(title)}</h2>${body}</section>`;
}

function overviewSection(a) {
  const g = a.git;
  const stats = [
    ['Files', fmtInt(a.totals.files)],
    ['Lines of code', a.totals.linesCounted ? fmtInt(a.totals.lines) : '—'],
    ['Size', fmtBytes(a.totals.bytes)],
    ['Languages', fmtInt(a.languages.length)],
  ];
  if (g?.commitCount != null) stats.push(['Commits', fmtInt(g.commitCount)]);
  if (g?.branch) stats.push(['Branch', escapeHtml(g.branch)]);
  const cards = stats.map(([k, v]) => `<div class="stat"><div class="stat-value">${v}</div><div class="stat-label">${escapeHtml(k)}</div></div>`).join('');
  const desc = a.description ? `<p class="lede">${escapeHtml(a.description)}</p>` : '<p class="lede dim">No description found in any manifest. Add one to package.json / pyproject.toml to make this page say what the project is for.</p>';
  return section('overview', 'Overview', `${desc}<div class="stats">${cards}</div>`);
}

function quickStartSection(a) {
  const parts = [];
  const n = a.manifests.node;
  if (n) {
    parts.push('<h3>Node.js</h3>');
    parts.push('<pre class="cmd">npm install\nnpm test</pre>');
    if (Object.keys(n.scripts).length) {
      const rows = Object.entries(n.scripts)
        .slice(0, 20)
        .map(([k, v]) => `<tr><td><code>npm run ${escapeHtml(k)}</code></td><td>${escapeHtml(v)}</td></tr>`)
        .join('');
      parts.push(`<table><thead><tr><th>Script</th><th>Runs</th></tr></thead><tbody>${rows}</tbody></table>`);
    }
    const meta = [];
    if (n.version) meta.push(`version ${escapeHtml(n.version)}`);
    if (n.license) meta.push(`license ${escapeHtml(n.license)}`);
    if (n.engines?.node) meta.push(`node ${escapeHtml(n.engines.node)}`);
    if (n.dependencies.length) meta.push(`${n.dependencies.length} deps, ${n.devDependencies.length} dev`);
    if (meta.length) parts.push(`<p class="dim">${meta.join(' · ')}</p>`);
    const bins = Object.entries(n.bin ?? {});
    if (bins.length) {
      parts.push(`<p><strong>CLI entry points:</strong> ${bins.map(([k, v]) => `<code>${escapeHtml(k)}</code> → <code>${escapeHtml(v)}</code>`).join(', ')}</p>`);
    }
  }
  const rust = a.manifests.rust;
  if (rust) parts.push(`<h3>Rust</h3><pre class="cmd">cargo build\ncargo test</pre><p class="dim">${escapeHtml(rust.name ?? '')} ${escapeHtml(rust.version ?? '')}</p>`);
  const go = a.manifests.go;
  if (go) parts.push(`<h3>Go</h3><pre class="cmd">go build ./...\ngo test ./...</pre><p class="dim">module ${escapeHtml(go.module ?? '')}${go.go ? ` · go ${escapeHtml(go.go)}` : ''}</p>`);
  const py = a.manifests.python;
  if (py) parts.push(`<h3>Python</h3><pre class="cmd">pip install -e .\npytest</pre><p class="dim">${escapeHtml(py.name ?? '')} ${escapeHtml(py.version ?? '')}${py.requirements != null ? `${py.requirements} requirements` : ''}</p>`);
  if (a.manifests.docker) parts.push('<h3>Docker</h3><pre class="cmd">docker build -t app .</pre>');
  if (a.manifests.ciWorkflows?.length) parts.push(`<p class="dim">CI: ${escapeHtml(a.manifests.ciWorkflows.join(', '))}</p>`);
  if (!parts.length) parts.push('<p class="dim">No recognized manifest files. Start from the file tree and README below.</p>');
  return section('quickstart', 'Quick start', parts.join('\n'));
}

function structureSection(a) {
  const maxBytes = Math.max(1, ...a.topDirs.map((d) => d.bytes));
  const rows = a.topDirs
    .slice(0, 30)
    .map(
      (d) => `<tr><td><code>${escapeHtml(d.name)}</code></td><td>${fmtInt(d.files)}</td><td>${fmtBytes(d.bytes)}</td><td class="barcell"><div class="bar" style="width:${Math.max(2, (d.bytes / maxBytes) * 100).toFixed(1)}%"></div></td></tr>`
    )
    .join('');
  const table = `<table><thead><tr><th>Path</th><th>Files</th><th>Size</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
  const keys = a.keyFiles.length
    ? `<h3>Start here</h3><ul class="keyfiles">${a.keyFiles.map((f) => `<li><code>${escapeHtml(f)}</code></li>`).join('')}</ul>`
    : '';
  const largest = a.largest.length
    ? `<h3>Largest files</h3><ul class="keyfiles">${a.largest.slice(0, 8).map((f) => `<li><code>${escapeHtml(f.path)}</code> <span class="dim">${fmtBytes(f.size)}</span></li>`).join('')}</ul>`
    : '';
  return section('structure', 'Structure', `${table}${keys}${largest}`);
}

function languagesSection(a) {
  if (!a.languages.length) return section('languages', 'Languages', '<p class="dim">No source files detected.</p>');
  const rows = a.languages
    .map(
      (l) => `<div class="lang-row"><span class="lang-name"><span class="dot" style="background:${escapeHtml(l.color)}"></span>${escapeHtml(l.name)}</span><div class="lang-track"><div class="lang-fill" style="width:${l.percent.toFixed(2)}%;background:${escapeHtml(l.color)}"></div></div><span class="lang-pct">${l.percent.toFixed(1)}%</span></div>`
    )
    .join('');
  return section('languages', 'Languages', rows);
}

function readmeSection(a) {
  if (!a.readme) return section('readme', 'README', '<p class="dim">No README found. This repo is missing its front door.</p>');
  return section('readme', `README <span class="dim">${escapeHtml(a.readme.path)}</span>`, `<article class="readme">${renderMarkdown(a.readme.content)}</article>`);
}

function gitSection(a) {
  const g = a.git;
  if (!g) return section('git', 'History', '<p class="dim">Not a git repository.</p>');
  const rows = [];
  if (g.firstCommit || g.lastCommit) rows.push(`<p class="dim">Active ${escapeHtml(g.firstCommit ?? '?')} → ${escapeHtml(g.lastCommit ?? '?')}${g.commitCount != null ? ` · ${fmtInt(g.commitCount)} commits` : ''}</p>`);
  if (g.authors.length) {
    rows.push(`<h3>Contributors</h3><ul class="keyfiles">${g.authors.map((p) => `<li>${escapeHtml(p.name)} <span class="dim">${p.commits} commits</span></li>`).join('')}</ul>`);
  }
  if (g.recent.length) {
    rows.push(`<h3>Recent commits</h3><pre class="cmd">${g.recent.map((l) => escapeHtml(l)).join('\n')}</pre>`);
  }
  return section('git', 'History', rows.join('\n'));
}

function filesSection(a) {
  const truncated = a.files.length > MAX_EMBEDDED_FILES;
  const data = truncated ? a.files.slice(0, MAX_EMBEDDED_FILES) : a.files;
  const note = truncated ? `<p class="dim">Showing ${MAX_EMBEDDED_FILES.toLocaleString()} of ${a.files.length.toLocaleString()} files.</p>` : '';
  return section('files', 'Files', `
    <input id="file-filter" type="search" placeholder="Filter ${fmtInt(a.files.length)} files… (e.g. src/ or .ts)" autocomplete="off" spellcheck="false">
    ${note}
    <ul id="file-list" class="file-list"></ul>
    <p class="dim"><span id="file-count"></span></p>
    <script id="file-data" type="application/json">${embedJson(data)}</script>`);
}

const CSS = `
:root { color-scheme: dark; --bg:#0d1117; --panel:#161b22; --border:#2d333b; --text:#e6edf3; --dim:#8b949e; --accent:#58a6ff; --accent2:#3fb950; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.55 -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; }
header.top { padding: 28px 32px 0; border-bottom: 1px solid var(--border); position: sticky; top: 0; background: rgba(13,17,23,.92); backdrop-filter: blur(6px); z-index: 10; }
header.top h1 { margin: 0 0 4px; font-size: 26px; letter-spacing: -0.02em; }
header.top .sub { color: var(--dim); font-size: 13px; margin-bottom: 14px; }
nav.tabs { display: flex; gap: 2px; overflow-x: auto; }
nav.tabs a { color: var(--dim); text-decoration: none; padding: 8px 14px; border-bottom: 2px solid transparent; font-size: 13px; white-space: nowrap; }
nav.tabs a:hover { color: var(--text); }
nav.tabs a.active { color: var(--accent); border-bottom-color: var(--accent); }
main { max-width: 1080px; margin: 0 auto; padding: 24px 32px 64px; }
.panel { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 20px 24px; margin: 18px 0; scroll-margin-top: 90px; }
.panel h2 { margin-top: 0; font-size: 18px; }
.panel h3 { font-size: 14px; text-transform: uppercase; letter-spacing: .06em; color: var(--dim); margin-top: 22px; }
.lede { font-size: 17px; }
.dim { color: var(--dim); }
.stats { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 14px; }
.stat { background: var(--bg); border: 1px solid var(--border); border-radius: 10px; padding: 12px 18px; min-width: 110px; }
.stat-value { font-size: 20px; font-weight: 650; }
.stat-label { color: var(--dim); font-size: 12px; text-transform: uppercase; letter-spacing: .05em; }
table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 12px; }
th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--border); }
th { color: var(--dim); font-size: 11px; text-transform: uppercase; letter-spacing: .05em; }
td code { font-size: 12px; }
.barcell { width: 35%; }
.bar { height: 8px; background: var(--accent); border-radius: 4px; opacity: .75; }
pre.cmd { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; overflow-x: auto; font-size: 13px; }
code { background: var(--bg); border: 1px solid var(--border); border-radius: 5px; padding: 1px 5px; font-size: 12.5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
pre.cmd code { background: none; border: 0; padding: 0; }
.keyfiles { columns: 2; padding-left: 18px; }
.keyfiles li { margin: 3px 0; break-inside: avoid; }
.lang-row { display: grid; grid-template-columns: 190px 1fr 48px; gap: 10px; align-items: center; margin: 6px 0; }
.lang-name { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
.lang-track { background: var(--bg); border-radius: 5px; height: 10px; overflow: hidden; }
.lang-fill { height: 100%; border-radius: 5px; }
.lang-pct { color: var(--dim); font-size: 12px; text-align: right; }
#file-filter { width: 100%; padding: 10px 12px; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 8px; font-size: 14px; margin: 6px 0 10px; }
.file-list { list-style: none; padding: 0; max-height: 480px; overflow: auto; border: 1px solid var(--border); border-radius: 8px; }
.file-list li { display: flex; justify-content: space-between; gap: 16px; padding: 4px 12px; font-family: ui-monospace, Menlo, monospace; font-size: 12px; border-bottom: 1px solid var(--border); }
.file-list li:nth-child(odd) { background: rgba(255,255,255,.02); }
.file-list .sz { color: var(--dim); }
.readme pre { background: var(--bg); border: 1px solid var(--border); padding: 12px; border-radius: 8px; overflow-x: auto; }
.readme h2,.readme h3,.readme h4 { margin-top: 1.2em; }
.readme img { max-width: 100%; }
footer { text-align: center; color: var(--dim); font-size: 12px; padding: 18px; border-top: 1px solid var(--border); }
@media (max-width: 640px) { .keyfiles { columns: 1; } .lang-row { grid-template-columns: 130px 1fr 44px; } main, header.top { padding-left: 16px; padding-right: 16px; } }
`;

const JS = `
const panels = [...document.querySelectorAll('.panel')];
const navLinks = [...document.querySelectorAll('nav.tabs a')];
const sections = [...document.querySelectorAll('main section.panel')];
function spy(){
  let current = sections[0]?.id;
  for (const s of sections) { if (s.getBoundingClientRect().top <= 120) current = s.id; }
  navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + current));
}
document.addEventListener('scroll', spy, { passive: true });
const dataEl = document.getElementById('file-data');
if (dataEl) {
  const files = JSON.parse(dataEl.textContent);
  const list = document.getElementById('file-list');
  const count = document.getElementById('file-count');
  const fmt = (n) => n < 1024 ? n + ' B' : (n/1024).toFixed(1) + ' KB';
  const render = (q) => {
    const needle = q.trim().toLowerCase();
    const hits = needle ? files.filter(f => f.path.toLowerCase().includes(needle)) : files;
    const shown = hits.slice(0, 500);
    list.innerHTML = shown.map(f => '<li><span>' + f.path.replace(/&/g,'&amp;').replace(/</g,'&lt;') + '</span><span class="sz">' + fmt(f.size) + '</span></li>').join('');
    count.textContent = hits.length.toLocaleString() + ' files' + (shown.length < hits.length ? ' (first ' + shown.length + ' shown)' : '');
  };
  const input = document.getElementById('file-filter');
  input.addEventListener('input', () => render(input.value));
  render('');
}
spy();
`;

export function renderHtml(a) {
  const title = escapeHtml(a.name);
  const nav = [
    ['overview', 'Overview'], ['quickstart', 'Quick start'], ['structure', 'Structure'],
    ['languages', 'Languages'], ['readme', 'README'], ['files', 'Files'], ['git', 'History'],
  ].map(([id, label]) => `<a href="#${id}">${label}</a>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="repospect ${TOOL_VERSION}">
<title>${title} — repospect</title>
<style>${CSS}</style>
</head>
<body>
<header class="top">
  <h1>${title}</h1>
  <div class="sub">A one-page tour of this repository · generated by <strong>repospect</strong> on ${escapeHtml(new Date(a.generatedAt).toISOString().slice(0, 10))}</div>
  <nav class="tabs">${nav}</nav>
</header>
<main>
${overviewSection(a)}
${quickStartSection(a)}
${structureSection(a)}
${languagesSection(a)}
${readmeSection(a)}
${filesSection(a)}
${gitSection(a)}
</main>
<footer>Generated by repospect v${TOOL_VERSION} · fully static, no external requests · <code>repospect</code> again to refresh</footer>
<script>${JS}</script>
</body>
</html>
`;
}
