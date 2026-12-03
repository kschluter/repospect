import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { LANGUAGES, FILENAME_LANGUAGES, IGNORED_DIRS, KEY_FILENAMES } from './langs.js';

const MAX_FILE_BYTES = 1024 * 1024;      // read at most 1 MB of any file
const MAX_LINE_COUNT_BYTES = 512 * 1024; // only count lines in files below this
const MAX_README_BYTES = 256 * 1024;
const MAX_SOURCE_FILE_BYTES = 32 * 1024;
const MAX_SOURCE_CANDIDATE_BYTES = 2 * 1024 * 1024;
const MAX_SOURCE_TOTAL_BYTES = 1024 * 1024;
const MAX_SOURCE_FILES = 400;

function languageFor(rel) {
  const base = path.basename(rel).toLowerCase();
  if (FILENAME_LANGUAGES[base]) return FILENAME_LANGUAGES[base];
  const ext = path.extname(base).toLowerCase();
  return LANGUAGES[ext] || null;
}

function walk(root) {
  const out = [];
  const stack = [''];
  while (stack.length) {
    const rel = stack.pop();
    const abs = path.join(root, rel);
    let entries;
    try {
      entries = fs.readdirSync(abs, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.git') && entry.isDirectory()) continue;
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name.toLowerCase())) continue;
        stack.push(childRel);
        continue;
      }
      if (!entry.isFile()) continue;
      let size = 0;
      try {
        size = fs.statSync(path.join(root, childRel)).size;
      } catch {
        continue;
      }
      out.push({ path: childRel, size });
    }
  }
  return out;
}

function readSmall(abs, maxBytes) {
  try {
    const fd = fs.openSync(abs, 'r');
    try {
      const buf = Buffer.alloc(Math.min(maxBytes, fs.fstatSync(fd).size));
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      return buf.subarray(0, n).toString('utf8');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

function countLines(abs) {
  try {
    const stat = fs.statSync(abs);
    if (stat.size > MAX_LINE_COUNT_BYTES) return null;
    const buf = fs.readFileSync(abs);
    if (buf.includes(0)) return null; // binary
    let n = 0;
    for (let i = 0; i < buf.length; i++) if (buf[i] === 10) n++;
    return buf.length && buf[buf.length - 1] !== 10 ? n + 1 : n;
  } catch {
    return null;
  }
}

function gitInfo(root) {
  const run = (args) => {
    try {
      return execFileSync('git', ['-C', root, ...args], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 5000,
      }).trim();
    } catch {
      return null;
    }
  };
  if (!fs.existsSync(path.join(root, '.git'))) return null;
  const branch = run(['rev-parse', '--abbrev-ref', 'HEAD']);
  const countRaw = run(['rev-list', '--count', 'HEAD']);
  const lastDate = run(['log', '-1', '--format=%cs']);
  const firstDate = run(['log', '--reverse', '--format=%cs', '--', '.']) ?.split('\n')[0] ?? null;
  const recent = run(['log', '-8', '--format=%h %cs %s']);
  const authorsRaw = run(['log', '--format=%an']);
  const authors = authorsRaw
    ? Object.entries(
        authorsRaw.split('\n').reduce((acc, a) => {
          if (a) acc[a] = (acc[a] || 0) + 1;
          return acc;
        }, {})
      )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, commits]) => ({ name, commits }))
    : [];
  return {
    branch,
    commitCount: countRaw ? Number(countRaw) : null,
    firstCommit: firstDate || null,
    lastCommit: lastDate,
    recent: recent ? recent.split('\n').filter(Boolean) : [],
    authors,
  };
}

function parseJson(abs) {
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch {
    return null;
  }
}

function parseManifests(root) {
  const found = {};
  const read = (rel) => (fs.existsSync(path.join(root, rel)) ? readSmall(path.join(root, rel), MAX_FILE_BYTES) : null);

  const pkg = read('package.json');
  if (pkg) {
    const json = parseJson(path.join(root, 'package.json'));
    if (json) {
      found.node = {
        ecosystem: 'Node.js',
        name: json.name ?? null,
        version: json.version ?? null,
        description: json.description ?? null,
        license: json.license ?? null,
        type: json.type ?? null,
        bin: json.bin ? (typeof json.bin === 'string' ? { [json.name ?? 'bin']: json.bin } : json.bin) : {},
        main: json.main ?? null,
        scripts: json.scripts ?? {},
        engines: json.engines ?? {},
        dependencies: Object.keys(json.dependencies ?? {}),
        devDependencies: Object.keys(json.devDependencies ?? {}),
      };
    }
  }

  const cargo = read('Cargo.toml');
  if (cargo) {
    const get = (key) => (cargo.match(new RegExp(`^${key}\\s*=\\s*"([^"]+)"`, 'm')) || [])[1] ?? null;
    found.rust = { ecosystem: 'Rust', name: get('name'), version: get('version'), edition: get('edition') };
  }

  const gomod = read('go.mod');
  if (gomod) {
    const moduleMatch = gomod.match(/^module\s+(\S+)/m);
    const goMatch = gomod.match(/^go\s+(\S+)/m);
    found.go = { ecosystem: 'Go', module: moduleMatch?.[1] ?? null, go: goMatch?.[1] ?? null };
  }

  const pyproject = read('pyproject.toml');
  if (pyproject) {
    const get = (key) => (pyproject.match(new RegExp(`^${key}\\s*=\\s*"([^"]+)"`, 'm')) || [])[1] ?? null;
    found.python = { ecosystem: 'Python', name: get('name'), version: get('version'), description: get('description') };
  } else if (fs.existsSync(path.join(root, 'requirements.txt'))) {
    const reqs = read('requirements.txt') ?? '';
    found.python = {
      ecosystem: 'Python',
      requirements: reqs.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).length,
    };
  }

  const composer = read('composer.json');
  if (composer) {
    const json = parseJson(path.join(root, 'composer.json'));
    if (json) found.php = { ecosystem: 'PHP', name: json.name ?? null, description: json.description ?? null };
  }

  if (fs.existsSync(path.join(root, 'Gemfile'))) found.ruby = { ecosystem: 'Ruby' };
  if (fs.existsSync(path.join(root, 'pom.xml'))) found.java = { ecosystem: 'Java (Maven)' };
  if (fs.existsSync(path.join(root, 'build.gradle')) || fs.existsSync(path.join(root, 'build.gradle.kts')))
    found.gradle = { ecosystem: 'Java/Kotlin (Gradle)' };

  found.docker = fs.existsSync(path.join(root, 'Dockerfile')) ||
    fs.existsSync(path.join(root, 'docker-compose.yml')) ||
    fs.existsSync(path.join(root, 'docker-compose.yaml')) ||
    fs.existsSync(path.join(root, 'Containerfile'));

  const workflowsDir = path.join(root, '.github', 'workflows');
  try {
    found.ciWorkflows = fs.readdirSync(workflowsDir).filter((f) => /\.(yml|yaml)$/.test(f));
  } catch {
    found.ciWorkflows = [];
  }

  return found;
}

export function findReadme(root) {
  const candidates = ['README.md', 'readme.md', 'Readme.md', 'README.markdown', 'README.rst', 'README.txt', 'README'];
  for (const name of candidates) {
    const abs = path.join(root, name);
    if (fs.existsSync(abs)) {
      return { path: name, content: readSmall(abs, MAX_README_BYTES) ?? '' };
    }
  }
  return null;
}

function sourcePriority(rel) {
  const base = path.basename(rel).toLowerCase();
  if (KEY_FILENAMES.has(base) || /^(readme|licen[cs]e)/.test(base)) return 0;
  if (languageFor(rel)) return 1;
  return 2;
}

// A bounded, text-only snapshot for the page's local chat tools. Never runs
// analyzed code; skips binaries and ignored dirs (already excluded by walk).
function collectSource(root, files) {
  const picked = [];
  let total = 0;
  const candidates = files
    .filter((f) => f.size > 0 && f.size <= MAX_SOURCE_CANDIDATE_BYTES)
    .sort((a, b) => sourcePriority(a.path) - sourcePriority(b.path) || a.size - b.size || a.path.localeCompare(b.path));
  for (const f of candidates) {
    if (picked.length >= MAX_SOURCE_FILES || total >= MAX_SOURCE_TOTAL_BYTES) break;
    const raw = readSmall(path.join(root, f.path), MAX_SOURCE_FILE_BYTES);
    if (raw == null || raw.includes('\0')) continue;
    const content = raw.replace(/\r\n/g, '\n').trimEnd();
    if (!content) continue;
    picked.push({ path: f.path, content, truncated: f.size > raw.length });
    total += content.length;
  }
  return picked;
}

export function analyze(root, { includeSource = true } = {}) {
  const absRoot = path.resolve(root);
  const files = walk(absRoot);

  const byLanguage = new Map(); // lang -> { files, bytes }
  const byExt = new Map();
  let totalBytes = 0;
  let lineCount = 0;
  let linesCounted = 0;

  for (const file of files) {
    totalBytes += file.size;
    const ext = path.extname(file.path).toLowerCase() || '(none)';
    byExt.set(ext, (byExt.get(ext) ?? 0) + 1);
    const lang = languageFor(file.path);
    if (lang) {
      const entry = byLanguage.get(lang[0]) ?? { name: lang[0], color: lang[1], files: 0, bytes: 0 };
      entry.files += 1;
      entry.bytes += file.size;
      byLanguage.set(lang[0], entry);
    }
    const lines = countLines(path.join(absRoot, file.path));
    if (lines !== null) {
      lineCount += lines;
      linesCounted += 1;
    }
  }

  const languages = [...byLanguage.values()].sort((a, b) => b.bytes - a.bytes);
  const languageBytes = languages.reduce((sum, l) => sum + l.bytes, 0);

  // Top-level (and one level of) directory rollup for the map section.
  const dirRollup = new Map();
  for (const file of files) {
    const parts = file.path.split('/');
    const top = parts.length > 1 ? parts[0] + '/' : '(root)';
    const entry = dirRollup.get(top) ?? { name: top, files: 0, bytes: 0 };
    entry.files += 1;
    entry.bytes += file.size;
    dirRollup.set(top, entry);
  }
  const topDirs = [...dirRollup.values()].sort((a, b) => b.bytes - a.bytes);

  const largest = [...files].sort((a, b) => b.size - a.size).slice(0, 10);

  const keyFiles = files
    .filter((f) => KEY_FILENAMES.has(path.basename(f.path).toLowerCase()) || /^(license|licence)(\..+)?$/i.test(path.basename(f.path)))
    .map((f) => f.path)
    .sort();

  const manifests = parseManifests(absRoot);
  const readme = findReadme(absRoot);
  const git = gitInfo(absRoot);

  let name = path.basename(absRoot);
  let description = null;
  if (manifests.node?.name) name = manifests.node.name;
  description =
    manifests.node?.description ??
    manifests.python?.description ??
    manifests.php?.description ??
    null;

  return {
    root: absRoot,
    name,
    description,
    generatedAt: new Date().toISOString(),
    totals: {
      files: files.length,
      bytes: totalBytes,
      lines: lineCount,
      linesCounted,
    },
    languages: languages.map((l) => ({
      ...l,
      percent: languageBytes ? (l.bytes / languageBytes) * 100 : 0,
    })),
    topDirs,
    largest,
    keyFiles,
    manifests,
    readme,
    git,
    source: includeSource ? collectSource(absRoot, files) : [],
    files: files.map((f) => ({ path: f.path, size: f.size })).sort((a, b) => a.path.localeCompare(b.path)),
  };
}
