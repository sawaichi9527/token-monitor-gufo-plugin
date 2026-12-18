# Changelog

## 1.2.1

Cache hit 카드가 lifetime 누적 대신 롤링 윈도 통계를 표시합니다.

- 새 설정 `cacheWindowMinutes`(기본 360분 = 6시간; 0 = lifetime 누적; 범위 0–1440). 유연성을 위해 `ttftWindowMinutes`와 분리; TTFT와 cache hit를 의미 있게 비교하려면 같은 값으로 설정하세요.
- 같은 카드, 같은 값(소수 1자리 적중률); tooltip에 활성 윈도와 input/cached/output 카운트 표시.
- 윈도는 플러그인 시작 또는 gufo 재시작부터 누적됩니다.

## 1.2.0

TTFT 카드가 lifetime 누적 대신 롤링 윈도 통계를 표시합니다.

- 새 설정 `ttftWindowMinutes`(기본 360분 = 6시간; 0 = lifetime 누적; 범위 0–1440). 윈도는 플러그인 시작 또는 gufo 재시작부터 누적되며 이전 이력은 복원할 수 없습니다.
- 같은 카드, 같은 네 값(mean,p50,p95,p99); tooltip에 활성 윈도 표시.

## 1.1.4

active-time 변경 후 표시 정돈.

- 폴링당 20 token 미만의 작은 버스트가 더 이상 decode/prefill 카드를 깜빡이지 않습니다. active-time 분모에서는 keepalive ping(약 0.2초에 5~16 token)이 높은 tok/s로 계산되어 표시 문턱을 넘기 때문입니다.
- 실제 버스트는 0에서 빠른 attack으로 즉시 표시됩니다(EMA로 수 초 동안 문턱을 넘을 때까지 기다리지 않음). 감쇠는 여전히 완만합니다.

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