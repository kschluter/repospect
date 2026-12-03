# repospect

**The grand tour of any codebase.** `repospect` analyzes a repository and writes a
single self-contained HTML page that gets a newcomer up to speed: overview stats,
quick-start commands, structure map, language breakdown, the README rendered inline,
a searchable file list, and git history — all self-contained in one file.

## Usage

```sh
npx repospect                 # tour the current repo, open the page in your browser
npx repospect path/to/repo
repospect --out docs/         # write docs/index.html instead of a temp file
repospect --no-open           # don't open a browser (CI, headless); prints the path
repospect --file              # open the raw file:// page instead of localhost
repospect --no-source         # omit file contents from the chat (smaller page)
```

No API keys, no dependencies, no cloud calls — analysis reads the files, runs `git log`
if available, and writes one static page. Safe to run on any repo: by default nothing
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
- **Chat** — only if a local Ollama server is running (see below)

## Ask the repo (optional, local Ollama)

If Ollama is running on `localhost:11434` when you open the page, a **Chat** tab
appears. Pick one of your installed models and ask questions about the repo;
the chosen model is remembered in `localStorage`, keyed by the page URL.

It is a tool-using agent, not a summarizer. The page embeds a bounded snapshot
of text files (up to 32 KB per file, 1 MB total, key files and small sources
first) and exposes `list_files`, `read_file` and `search` to the model. The
browser runs those calls locally against the snapshot, shows each step, then
streams the answer. Models without tool support still answer from the summary.
No API key and no cloud service are involved; the page talks only to your own
machine.

That snapshot lives inside the generated HTML — use `--no-source` if you plan to
publish the page or don't want source text in it. Binary files and ignored
directories are never embedded.

By default the CLI serves the page on a stable `http://127.0.0.1` port while it
runs (Ctrl+C to stop). That gives the page an origin Ollama already trusts, so
no Ollama settings need changing. The port is derived from the repo path, so
your model choice persists across runs. `--no-open` skips the server entirely.

`--file` opens the generated HTML directly from disk. Browsers send an opaque
origin for `file://` pages, which Ollama rejects by default; in that mode the
tab shows a hint. To use chat from a raw file, set `OLLAMA_ORIGINS=*` and restart
Ollama, or serve the output folder over `http://localhost` yourself.

## Develop

```sh
npm test
```

Zero runtime dependencies. Requires Node >= 18.

