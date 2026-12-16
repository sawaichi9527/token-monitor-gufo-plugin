# Changelog

## 1.1.4

Speed display polish after the active-time change.

- Tiny bursts (fewer than 20 tokens per poll window) no longer flash the decode/prefill cards — with active-time denominators a keepalive ping (5–16 tokens in ~0.2s) would otherwise compute a high tok/s and pass the display threshold.
- Real bursts now show immediately (fast attack from zero) instead of climbing through the EMA for several seconds before crossing the threshold; decay remains slow.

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