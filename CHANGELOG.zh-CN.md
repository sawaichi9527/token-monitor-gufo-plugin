# Changelog

## 1.2.1

缓存命中卡片改为滚动窗口统计（取代原本 lifetime 累计）。

- 新设置 `cacheWindowMinutes`（默认 360 分钟＝6 小时；0 = 全生命周期累计；范围 0–1440）。与 `ttftWindowMinutes` 分开设置保留弹性；建议两者设相同值，方便 TTFT 与 cache hit 并排做有意义的比较。
- 同一张卡、同一个值（一位小数命中率）；tooltip 会注明当前窗口与窗口内的 input/cached/output 计数。
- 窗口自外挂启动或 gufo 重启后开始累积。

## 1.2.0

首字延迟卡片改为滚动窗口统计（取代原本自 gufo 启动的 lifetime 累计）。

- 新设置 `ttftWindowMinutes`（默认 360 分钟＝6 小时；0 = 全生命周期累计；范围 0–1440）。窗口自外挂启动或 gufo 重启后开始累积，更早的历史无法回填。
- 同一张卡、同样四个数值（mean,p50,p95,p99）；tooltip 会注明当前窗口。

## 1.1.4

active-time 改动后的显示润饰。

- 每轮 poll 少于 20 token 的微小 burst 不再让解码/预填卡闪动——active-time 分母下，保活 ping（约 0.2 秒 5–16 token）会算出高 tok/s 而通过显示门槛。
- 真实 burst 改为立即显示（从零快速 attack），不再需要数秒爬过 EMA 门槛；衰减仍维持缓慢。

## 1.1.3

高缓存、短 burst 流量下的吞吐准确性。

- 解码与预填速率改用引擎的**有效处理时间**作分母（Δtokens／Δ`prompt_seconds_total`、Δ`tokens_predicted_total`／Δ`tokens_predicted_seconds_total`），取代实际经过时间；短生成 burst 落在 idle 慢轮询窗口内不再被稀释或隐藏。缺少计数器时回退墙钟时间。
- 工作槽「上次活跃」改为 token 计数器一有移动就更新——即使 `/slots` 取样错过短暂的 in-flight 窗口也能看到线索。
- 速率 tooltip 注明基准（有效处理时间／实际经过时间）。

## 1.1.2

文档/元数据同步版：六语 README/CHANGELOG、自架 catalog 打包（catalog.json＋.tmplugin）、repo 首页双语。执行档无变更。

## 1.1.1

首个公开版本。

- gufo serve 实例的六卡实时面板：decode/prefill tok/s（EMA 平滑、三态 idle 语义）、queue depth、TTFT mean/p50/p95/p99（ms、对齐字段）、cache hit %、slots。
- 自适应轮询：可配置 idle 间隔；活动立即切 1s；基于时间的迟滞回到 idle 间隔。
- 引擎用量 self-ingest 进 Token Monitor 原生总量（hub `/api/ingest`）。
- 多实例监控；英文与简体中文界面，跟随 App 语系。