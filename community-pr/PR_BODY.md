# PR: add gufo-monitor plugin

## What

Adds `gufo-monitor`, a Token Monitor plugin that watches **gufo serve** instances (Strix Halo inference engine) and renders a six-card live panel: decode/prefill tok/s (EMA-smoothed, three-state idle semantics), queue depth, TTFT mean/p50/p95/p99 (ms), cache hit %, and slots. gufo is not among the built-in collectors, so this plugin polls each instance's Prometheus `/metrics`, `/slots` and `/v1/models`.

Optional self-ingest POSTs a synthetic device record to the hub `/api/ingest` so native TOTAL TOKENS can include engine usage.

## Contents

- `plugins/gufo-monitor/` — manifest (`tmApi: 1`, no engines floor beyond catalog `>=0.80.0`), ui.mjs, backend.cjs, panel.css, six-locale READMEs, six-locale CHANGELOGs, LICENSE (MIT).
- `scripts/common.mjs` — register `gufo-monitor` in `ids` (diff in `common.mjs.diff`).
- No npm runtime dependencies; Node built-ins only.

## Verification performed

- Built with the pinned host tooling: `scripts/build-plugin-package.js` → `gufo-monitor@1.1.1`, SHA-256 `e6bda14fd099270d98fa91e0a8264cc6b5273ce37ce110c50d109134f01f33ae`.
- Installed and exercised on two live hosts (AMD Strix Halo, gufo v0.41.x) behind litellm + PostgreSQL 16: adaptive polling, idle/live card semantics, hub self-ingest, multi-instance (two models on different ports), zh-TW/EN locale following.
- Plugin API is experimental (`tmApi: 1`); backend uses only documented `ctx.host`/`ctx.backend` contracts.

## Notes for reviewers

- gufo counters are cumulative since gufo start; the plugin detects resets and keeps accumulating.
- The plugin needs network reach to each gufo port from the machine running Token Monitor; gufo has no auth by design.
- ko/ja/pt-BR/zh-CN translations are machine-assisted; happy to refine via issues.