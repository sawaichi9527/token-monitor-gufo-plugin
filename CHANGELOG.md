# Changelog

## 1.1.2

Docs/metadata sync release: six-locale READMEs and CHANGELOGs, custom catalog packaging (self-hosted catalog.json + .tmplugin), bilingual repo front page. No runtime changes.

## 1.1.1

First public release.

- Six-card live dashboard for gufo serve instances: decode/prefill tok/s (EMA-smoothed, three-state idle semantics), queue depth, TTFT mean/p50/p95/p99 (ms, aligned fields), cache hit %, slots.
- Adaptive polling: configurable idle interval; activity switches to 1s immediately; time-based hysteresis back to idle interval.
- Self-ingest of engine usage into Token Monitor native totals via hub `/api/ingest`.
- Multi-instance monitoring; English and Traditional Chinese UI following the App language.