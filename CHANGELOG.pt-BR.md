# Changelog

## 1.2.1

O cartão Cache hit agora mostra estatísticas em janela móvel em vez do acumulado lifetime.

- Nova configuração `cacheWindowMinutes` (padrão 360 = 6h; 0 = acumulado lifetime; faixa 0–1440). Mantida separada de `ttftWindowMinutes` por flexibilidade; ajuste ambas para o mesmo valor para uma comparação significativa TTFT/cache.
- Mesmo cartão, mesmo valor (taxa de acerto com uma casa decimal); o tooltip indica a janela ativa e as contagens input/cached/output da janela.
- A janela acumula desde o início do plugin ou um reinício do gufo.

## 1.2.0

O cartão TTFT agora mostra estatísticas em janela móvel em vez do acumulado lifetime.

- Nova configuração `ttftWindowMinutes` (padrão 360 = 6h; 0 = acumulado lifetime; faixa 0–1440). A janela acumula desde o início do plugin ou um reinício do gufo — histórico anterior não é reconstruível.
- Mesmo cartão, mesmos quatro valores (mean,p50,p95,p99); o tooltip indica a janela ativa.

## 1.1.4

Ajuste de exibição após a mudança para active-time.

- Pequenos burts (menos de 20 tokens por poll) não piscam mais os cartões decode/prefill — com o denominador active-time, um keepalive ping (5–16 tokens em ~0,2s) calcularia um tok/s alto e passaria do limiar de exibição.
- Bursts reais agora aparecem imediatamente (fast attack a partir do zero) em vez de subir pelo EMA por vários segundos antes de cruzar o limiar; o decaimento continua lento.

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