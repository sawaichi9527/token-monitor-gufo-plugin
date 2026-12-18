# Changelog

## 1.2.1

快取命中卡片改為滾動窗口統計（取代原本 lifetime 累計）。

- 新設定 `cacheWindowMinutes`（預設 360 分鐘＝6 小時；0 = 全生命週期累計；範圍 0–1440）。與 `ttftWindowMinutes` 分開設定保留彈性；建議兩者設相同值，方便 TTFT 與 cache hit 並排做有意義的比較。
- 同一張卡、同一個值（一位小數命中率）；tooltip 會註明目前窗口與窗口內的 input/cached/output 計數。
- 窗口自外掛啟動或 gufo 重啟後開始累積。

## 1.2.0

首字延遲卡片改為滾動窗口統計（取代原本自 gufo 啟動的 lifetime 累計）。

- 新設定 `ttftWindowMinutes`（預設 360 分鐘＝6 小時；0 = 全生命週期累計；範圍 0–1440）。窗口自外掛啟動或 gufo 重啟後開始累積，更早的歷史無法回填。
- 同一張卡、同樣四個數值（mean,p50,p95,p99）；tooltip 會註明目前窗口。

## 1.1.4

active-time 改動後的顯示修飾。

- 每輪 poll 少於 20 token 的微小 burst 不再讓解碼/預填卡閃動——active-time 分母下，保活 ping（約 0.2 秒 5–16 token）會算出高 tok/s 而通過顯示門檻。
- 真實 burst 改為立即顯示（从零快速 attack），不再需要數秒爬過 EMA 門檻；衰減仍維持緩慢。

## 1.1.3

高快取、短 burst 流量下的吞吐準確性。

- 解碼與預填速率改用引擎的**有效處理時間**為分母（Δtokens／Δ`prompt_seconds_total`、Δ`tokens_predicted_total`／Δ`tokens_predicted_seconds_total`），取代實際經過時間；短生成 burst 落在 idle 慢輪詢窗口內不再被稀釋或隱藏。缺少計數器時回退牆鐘時間。
- 工作槽「上次活躍」改為 token 計數器一有移動就更新——即使 `/slots` 取樣錯過短暫的 in-flight 窗口也能看到線索。
- 速率 tooltip 註明基準（有效處理時間／實際經過時間）。

## 1.1.2

文件/後設資料同步版：六語 README/CHANGELOG、自架 catalog 打包（catalog.json＋.tmplugin）、repo 首頁雙語。執行檔無變更。

## 1.1.1

首次公開版本。

- gufo serve 实例的六卡实时面板：decode/prefill tok/s（EMA 平滑、三态 idle 语义）、queue depth、TTFT mean/p50/p95/p99（ms、对齐字段）、cache hit %、slots。
- 自适应轮询：可配置 idle 间隔；活动立即切 1s；基于时间的迟滞回到 idle 间隔。
- 引擎用量 self-ingest 进 Token Monitor 原生总量（hub `/api/ingest`）。
- 多实例监控；英文与繁体中文界面，跟随 App 语系。