# repospect

**The grand tour of any codebase.** `repospect` analyzes a repository and writes a
single self-contained HTML page that gets a newcomer up to speed: overview stats,
quick-start commands, structure map, language breakdown, the README rendered inline,
a searchable file list, and git history — all offline, in one file.

## Usage

```sh
npx repospect                 # tour the current repo, open the page in your browser
npx repospect path/to/repo
repospect --out docs/         # write docs/index.html instead of a temp file
repospect --no-open           # don't open a browser (CI, headless); prints the path
```

No network, no API keys, no dependencies — it reads the files, runs `git log` if
available, and writes one static page. Safe to run on any repo: by default nothing
is written into the analyzed repository, the page goes to a temp directory
(`os.tmpdir()`), which your OS cleans up on its own. Use `--out docs/` if you want
to keep it (e.g. commit it to a docs site — then add it to git deliberately).

## What the page shows

- **Overview** — files, lines of code, size, commit count
- **Quick start** — detected ecosystem (Node / Rust / Go / Python / Docker), install/test commands, scripts, CLI entry points
- **Structure** — top-level directories by size, "start here" key files, largest files
- **Languages** — byte-weighted language breakdown
- **README** — rendered inline (a small, escaped Markdown subset)
- **Files** — searchable index of every file
- **History** — branches, commit count, top contributors, recent commits

## Develop

```sh
npm test
```

Zero runtime dependencies. Requires Node >= 18.

## Publishing

Not published yet. The name is free: `registry.npmjs.org/repospect` answered 404
(no such package) when checked on 2026-12-02, so `repospect` — name and binary
alike — is available. Re-check before publishing, since that is a point-in-time
fact.
