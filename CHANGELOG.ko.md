# Changelog

## 1.1.2

Docs/metadata sync release: six-locale READMEs/CHANGELOGs, self-hosted catalog packaging, bilingual repo front page. No runtime changes.

## 1.1.1

First public release.

- gufo serve instances: six-card live panel — decode/prefill tok/s (EMA smoothing, three-state idle semantics), queue depth, TTFT mean/p50/p95/p99 (ms, aligned fields), cache hit %, slots.
- Adaptive polling: configurable idle interval; activity switches to 1s immediately; time-based hysteresis back to the idle interval.
- Engine usage self-ingest into Token Monitor native totals (hub `/api/ingest`).
- Multi-instance monitoring; English and Traditional Chinese UI following the App language.