# Gufo Monitor

<p align="center">
  <strong>EN</strong> | <a href="./README.zh-TW.md">繁</a> | <a href="./README.zh-CN.md">简</a> | <a href="./README.ko.md">KO</a> | <a href="./README.ja.md">JA</a> | <a href="./README.pt-BR.md">PT</a>
</p>

A [Token Monitor](https://github.com/Javis603/token-monitor) plugin that watches **gufo serve** instances (the Strix Halo inference engine) and shows live engine health on your Token Monitor dashboard.

gufo is not one of Token Monitor's built-in collectors, so this plugin fills that gap: it polls each gufo instance's Prometheus `/metrics`, `/slots` and `/v1/models` endpoints and renders a six-card live panel, optionally publishing engine usage back into Token Monitor's native totals via the hub ingest API.

## 簡介（繁體中文）

[Token Monitor](https://github.com/Javis603/token-monitor) 的外掛，監控 **gufo serve**（Strix Halo 推理引擎）實例，在 Token Monitor 面板顯示引擎健康狀態。gufo 不在內建收集器清單裡，本外掛輪詢每個 gufo 實例的 Prometheus `/metrics`、`/slots` 與 `/v1/models`，繪製六卡即時面板（解碼/預填 tok/s、佇列深度、首字延遲 mean/p50/p95/p99、快取命中 %、工作槽），並可選地透過 hub ingest API 把引擎用量回報進原生 TOTAL TOKENS。支援自適應輪詢（idle 慢輪、active 快輪）、多實例監控與繁中/英文介面。完整文件見 [README.zh-TW.md](README.zh-TW.md)。

## 简介（简体中文）

[Token Monitor](https://github.com/Javis603/token-monitor) 插件，监控 **gufo serve**（Strix Halo 推理引擎）实例，在 Token Monitor 面板显示引擎健康状态。gufo 不在内建收集器清单里，本外挂轮询每个 gufo 实例的 Prometheus `/metrics`、`/slots` 与 `/v1/models`，绘制六卡实时面板（解码/预填 tok/s、队列深度、首字延迟 mean/p50/p95/p99、缓存命中 %、工作槽），并可选地通过 hub ingest API 把引擎用量回报进原生 TOTAL TOKENS。支持自适应轮询（idle 慢轮、active 快轮）、多实例监控与简中/英文界面。完整文档见 [README.zh-CN.md](README.zh-CN.md)。

## Features

- **Decode / Prefill tok/s** — EMA-smoothed live rates with physical plausibility clamps; three-state idle semantics (live → frozen last value → 0);
- **Queue depth** — `llamacpp:requests_deferred` plus in-flight count;
- **TTFT ms** — rolling-window mean, p50, p95, p99 from the gufo histogram (default 6h, configurable; 0 = lifetime cumulative; space-padded aligned fields);
- **Cache hit %** — rolling-window prefix-cache hit rate (one decimal; default 6h, configurable; 0 = lifetime cumulative);
- **Slots** — active/total sessions with per-slot decoded-token detail;
- **Adaptive polling** — idle interval configurable; any detected activity switches to 1s polling immediately; after activity stops, fast polling is held for ~the idle interval, then steps down;
- **Self-ingest** — optionally POST a synthetic device record to a Token Monitor hub so native TOTAL TOKENS includes gufo engine usage;
- **i18n** — English and Traditional Chinese, follows the App language;
- Multi-instance: monitor several gufo services (different models/ports) side by side.

## Install

Via custom catalog (recommended, gets updates):

1. Token Monitor → Settings → Plugins → Discover → More actions → Custom catalog sources;
2. Add `https://raw.githubusercontent.com/sawaichi9527/token-monitor-gufo-plugin/main/catalog.json`;
3. Install **Gufo Monitor** from the source.

Or manually: download `dist/gufo-monitor-1.1.1.tmplugin` (Install from file), or import the `plugin/` folder.

## Setup

Plugin settings:

| Setting | Meaning |
|---|---|
| Gufo base URLs | One entry per gufo service, comma/newline separated, e.g. `http://127.0.0.1:1934,http://127.0.0.1:1935`. gufo has no auth; check firewall/reverse proxy. |
| Idle poll interval (seconds) | Idle-state polling interval; activity switches to 1s; 0 = always 1s. |
| Speed smoothing time constant | EMA τ in seconds; 0 disables smoothing. |
| Show raw /metrics dump | Debug drawer listing raw Prometheus samples. |
| Publish usage to hub / Hub URL / Hub secret / Ingest device ID / Ingest interval | Self-ingest into Token Monitor native totals. |

## Notes

- The plugin backend runs with the OS user's authority on the machine where Token Monitor runs; it needs network reach to each gufo port.
- gufo counters are cumulative since gufo start; restarting gufo resets them (the plugin detects resets and keeps accumulating).
- Plugin API is experimental (`tmApi: 1`); future Token Monitor updates may require a plugin update.

## License

MIT — see [LICENSE](LICENSE).