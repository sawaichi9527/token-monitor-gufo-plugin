# Changelog

## 1.1.3

Throughput accuracy under bursty/cached traffic.

- Decode/prefill rates now use the engine's active processing time as the denominator (Δtokens / Δ`prompt_seconds_total`, Δ`tokens_predicted_total` / Δ`tokens_predicted_seconds_total`) instead of wall-clock time, so short generation bursts between idle polls are no longer diluted or hidden. Falls back to wall time when the counters are absent.
- Slots "last active" now updates from token-counter movement even when the `/slots` sample misses the brief in-flight window.
- Rate tooltips state the basis (active-time / wall-time).

## 1.1.2

Docs/metadata sync release: six-locale READMEs/CHANGELOGs, self-hosted catalog packaging, bilingual repo front page. No runtime changes.

## 1.1.1

First public release.

- gufo serve instances: six-card live panel — decode/prefill tok/s (EMA smoothing, three-state idle semantics), queue depth, TTFT mean/p50/p95/p99 (ms, aligned fields), cache hit %, slots.
- Adaptive polling: configurable idle interval; activity switches to 1s immediately; time-based hysteresis back to the idle interval.
- Engine usage self-ingest into Token Monitor native totals (hub `/api/ingest`).
- Multi-instance monitoring; English and Traditional Chinese UI following the App language.