# Changelog

## 1.1.2

文件/後設資料同步版：六語 README/CHANGELOG、自架 catalog 打包（catalog.json＋.tmplugin）、repo 首頁雙語。執行檔無變更。

## 1.1.1

首次公開版本。

- gufo serve 实例的六卡实时面板：decode/prefill tok/s（EMA 平滑、三态 idle 语义）、queue depth、TTFT mean/p50/p95/p99（ms、对齐字段）、cache hit %、slots。
- 自适应轮询：可配置 idle 间隔；活动立即切 1s；基于时间的迟滞回到 idle 间隔。
- 引擎用量 self-ingest 进 Token Monitor 原生总量（hub `/api/ingest`）。
- 多实例监控；英文与繁体中文界面，跟随 App 语系。