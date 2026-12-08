---
ijfw_version: 1.3.2
ijfw_schema: 1
type: software
primary_type: software
secondary_types: []
confidence: 0.94
detected_at: 2026-12-08T02:46:58.130Z
signals:
  - kind: agents_md_frontmatter
    weight: 0.9
    value: software
  - kind: manifest
    weight: 0.9
    manifests: [package.json, package.json]
  - kind: file_extension_ratio
    weight: 0.7
    domain: software
    ratio: 0.794
    count: 201
  - kind: file_extension_ratio
    weight: 0.7
    domain: business
    ratio: 0.186
    count: 47
  - kind: filename_pattern
    weight: 0.2
    domain: content
    name: seo_checker.py
  - kind: filename_pattern
    weight: 0.2
    domain: content
    name: seo-specialist.md
---
## graphify

This project has a graphify knowledge graph at graphify-out/.

Rules:
- Before answering architecture or codebase questions, read graphify-out/GRAPH_REPORT.md for god nodes and community structure
- If graphify-out/wiki/index.md exists, navigate it instead of reading raw files
- After modifying code files in this session, run `python3 -c "from graphify.watch import _rebuild_code; from pathlib import Path; _rebuild_code(Path('.'))"` to keep the graph current

## Project source of truth

- Roadmap: `.gsd/ROADMAP.md` (only live roadmap) · Status: `.gsd/STATE.md` · Product: `brain/prd.md`
- Brand: `DESIGN.md` — civic glass-teal, tokens in `src/app/globals.css`. The dark "uBTC" system and `/launch`, `/vault` pages are archived in `archive/design-dark-v1/`; never use them for new work.
- `archive/` is reference only; it is excluded from TypeScript, ESLint and the build.

<!-- IJFW-MEMORY-START -->
Project memory at .ijfw/memory/. Call `ijfw_memory_prelude` for full context.
<!-- IJFW-MEMORY-END -->

<!-- IJFW-AGENTS-START -->
No project agents yet. Run `ijfw team` to set them up.
<!-- IJFW-AGENTS-END -->
