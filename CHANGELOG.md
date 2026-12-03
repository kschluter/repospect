# Changelog

## Unreleased (v0.2.0)

### Added

- Optional chat tab, shown only when a local Ollama server answers on `localhost:11434`.
- Model picker saved to `localStorage` per page URL; replies stream as they are generated.
- Tool-using chat: `list_files`, `read_file` and `search` run in the browser over a bounded, text-only snapshot of the repo. Tool steps are shown in the transcript.
- The CLI serves the page on a stable `http://127.0.0.1` origin by default, so Ollama works with no configuration; `--file` opens the raw `file://` page instead.
- `--no-source` omits embedded file contents from the page.

### Changed

- Navigation tabs now offset by the measured sticky-header height, landing at the top of the linked section.
