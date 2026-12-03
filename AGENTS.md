# AGENTS.md — repospect

Guidance for agents working in this repository. Read this before editing.

## What this is

`repospect` is a zero-dependency Node CLI (Node >= 18, ESM) that analyzes a
repository and writes a **single self-contained HTML page** explaining it to a
newcomer: overview stats, quick-start commands, structure map, language
breakdown, README rendered inline, a searchable file index, and git history.

It exists to be run inside *other* repos (`npx repospect`), so its output —
not its own repo — is the product.

## Layout

- `bin/repospect.js` — CLI entry (arg parsing, `--out`, `--no-open`, `--help`, `--version`)
- `src/analyze.js` — filesystem/manifest/git analysis → plain data object
- `src/langs.js` — extension→language map, ignored dirs, key-file list
- `src/markdown.js` — tiny escaped Markdown subset for the README section
- `src/render.js` — HTML template (inline CSS + tiny inline JS, dark theme)
- `src/generate.js` — wires analyze → render → write `index.html` (temp dir unless `--out`)
- `src/open.js` — best-effort cross-platform browser open (`--no-open` skips it)
- `test/analyze.test.mjs` — `node --test` suite

## Invariants — do not break these

1. **Zero runtime dependencies.** No packages, ever, without an explicit owner
   decision. Dev tooling stays stdlib (`node --test`). This is what makes
   `npx repospect` fast and safe to run on any repo.
2. **The output page loads nothing external.** No `<script src>`, no
   `<link href>`, no CDN fonts, no images. Everything inline. `test/analyze.test.mjs`
   asserts this — keep it green. If you add an asset, inline it.
3. **Escape everything.** All repo-derived strings go through `escapeHtml`
   (or `renderMarkdown`, which escapes first). A malicious README must not be
   able to inject HTML/JS into the page.
4. **Analysis is read-only and offline.** `analyze()` walks the target tree,
   reads manifests/READMEs, and shells out to `git log` (guarded, 5 s timeout).
   Never phone home, never execute the analyzed repo's code, never install
   anything into it.
5. **Ignored dirs stay ignored** (`.git`, `node_modules`, build output, …) —
   see `IGNORED_DIRS` in `src/langs.js`. Don't add the user's source dirs.

## Conventions

- ESM only (`"type": "module"`). CommonJS interop is not a goal.
- No build step. `src/` is shipped as-is via `files` in `package.json`.
- Keep the page usable with JS disabled where practical; JS only powers the
  file filter and nav highlighting.
- CLI changes must keep `--help` accurate and exit codes meaningful
  (0 ok, 1 runtime error, 2 usage error).

## Testing

```sh
npm test        # node --test test/
```

Tests build fixtures in `os.tmpdir()` — never point them at a real repo, and
never at this one. When you add analysis, add a fixture test beside it.

## Git

No commits and no destructive git operations — no `reset`, `revert`, `checkout --`,
`restore`, `stash`, `clean`, `gc`, branch deletion, forced push, or history rewrites —
without the user's explicit permission in this conversation. "Ship it" is not
permission. Leave the working tree dirty and report what changed; the user decides
when and what to commit.

## Naming / publishing

- npm name `repospect`; binary `repospect`. Published as `repospect@0.1.0` (2026-12-02).
  The name is ours now — don't rename.
- Publishing is a deliberate act by the owner, not something to do on your own.
- Before any publish: bump `version`, keep `files` narrow, confirm
  `npm pack --dry-run` contents. Publishing to npm goes through npm's staged
  release flow: `npm publish` creates the package/staged version, then the
  release must be approved (npmjs.com or `npm stage approve`) before it is live.
- README.md is the npm package page. Keep maintainer-only notes out of it —
  if a section wouldn't make sense to a stranger installing the package, it
  belongs here in AGENTS.md, not in the README.

## Releasing (the whole procedure)

```sh
npm version patch        # or minor / major — bumps package.json, commits, tags vX.Y.Z
git push --follow-tags
npm publish              # stages the release; approve it on npmjs.com if asked
```

`prepublishOnly` runs the test suite, so `npm publish` fails rather than
shipping red. Never hand-edit `version`, never force-publish or unpublish —
fix forward with the next version.
