# Changelog

## 1.1.3

Throughput accuracy under bursty/cached traffic.

- Decode and prefill rates now use the engine's active processing time as the denominator (Δtokens / Δ`prompt_seconds_total`, Δ`tokens_predicted_total` / Δ`tokens_predicted_seconds_total`) instead of wall-clock time, so short generation bursts between idle polls are no longer diluted or hidden. Falls back to wall-time when the counters are absent.
- Slots "last active" is now updated whenever the token counters move, even if the `/slots` sample missed the brief in-flight window.
- Rate tooltips now state the basis (active-time / wall-time).

## 1.1.2

Docs/metadata sync release: six-locale READMEs and CHANGELOGs, custom catalog packaging (self-hosted catalog.json + .tmplugin), bilingual repo front page. No runtime changes.

## 1.1.1

First public release.

- Six-card live dashboard for gufo serve instances: decode/prefill tok/s (EMA-smoothed, three-state idle semantics), queue depth, TTFT mean/p50/p95/p99 (ms, aligned fields), cache hit %, slots.
- Adaptive polling: configurable idle interval; activity switches to 1s immediately; time-based hysteresis back to idle interval.
- Self-ingest of engine usage into Token Monitor native totals via hub `/api/ingest`.
- Multi-instance monitoring; English and Traditional Chinese UI following the App language.