# Gufo Monitor

A [Token Monitor](https://github.com/Javis603/token-monitor) plugin that watches **gufo serve** instances (the Strix Halo inference engine) and shows live engine health on your Token Monitor dashboard.

gufo is not one of Token Monitor's built-in collectors, so this plugin fills that gap: it polls each gufo instance's Prometheus `/metrics`, `/slots` and `/v1/models` endpoints and renders a six-card live panel, optionally publishing engine usage back into Token Monitor's native totals via the hub ingest API.

## Features

- **Decode / Prefill tok/s** — EMA-smoothed live rates with physical plausibility clamps; three-state idle semantics (live → frozen last value → 0);
- **Queue depth** — `llamacpp:requests_deferred` plus in-flight count;
- **TTFT ms** — cumulative mean, p50, p95, p99 from the gufo histogram (space-padded aligned fields);
- **Cache hit %** — cumulative prefix-cache hit rate (one decimal);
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