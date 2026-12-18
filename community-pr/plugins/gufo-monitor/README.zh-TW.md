# Gufo Monitor

[Token Monitor](https://github.com/Javis603/token-monitor) 的外掛，監控 **gufo serve**（Strix Halo 推理引擎）实例，在 Token Monitor 面板上顯示引擎健康狀態。

gufo 不在 Token Monitor 內建收集器清單裡，本外掛補上這個缺口：輪詢每個 gufo 实例的 Prometheus `/metrics`、`/slots` 與 `/v1/models`，繪製六卡即時面板，並可選地透過 hub ingest API 把引擎用量回報进 Token Monitor 原生總量。

## 功能

- **解碼／預填 tok/s** — EMA 平滑即時速率＋物理合理性钳制；三態 idle 語義（live → 冻結最後值 → 0）；
- **佇列深度** — `llamacpp:requests_deferred` ＋ in-flight 件數；
- **首字延遲 ms** — gufo histogram 的滾動窗口 mean、p50、p95、p99（可設，預設 6 小時；0 = 全生命週期累計；空格對齊欄位）；
- **快取命中 %** — 滾動窗口 prefix-cache 命中率（一位小數；可設，預設 6 小時；0 = 全生命週期累計）；
- **工作槽** — active/total session 與每 slot 已生成 token 明細；
- **自適應輪詢** — idle 間隔可設；偵測到活動立即切 1s；活動停止後 fast 轮询维持約 idle 間隔秒数再步降；
- **Self-ingest** — 可選把虛擬裝置記錄 POST 到 Token Monitor hub，讓原生 TOTAL TOKENS 纳入 gufo 引擎用量；
- **i18n** — 英文與繁體中文，跟隨 App 語系；
- 多实例：同時監控多個 gufo 服务（不同模型/不同 port）。

## 安裝

自訂 catalog（推薦，可取得更新）：

1. Token Monitor → Settings → Plugins → Discover → More actions → Custom catalog sources；
2. 加入 `https://raw.githubusercontent.com/sawaichi9527/token-monitor-gufo-plugin/main/catalog.json`；
3. 從該來源安裝 **Gufo Monitor**。

或手動：下載 `dist/gufo-monitor-1.1.1.tmplugin`（Install from file），或直接 import `plugin/` 資料夾。

## 設定

| 設定 | 意義 |
|---|---|
| Gufo base URLs | 每個 gufo 服务一個，逗號/換行分隔，例如 `http://127.0.0.1:1934,http://127.0.0.1:1935`。gufo 無 auth，請確認防火牆/反向代理。 |
| Idle poll interval (seconds) | idle 状態輪詢間隔；有活動切 1s；0 = 恒定 1s。 |
| Speed smoothing time constant | EMA τ（秒）；0 = 关闭平滑。 |
| Show raw /metrics dump | 除錯抽屜，列出原始 Prometheus 樣本。 |
| Publish usage to hub / Hub URL / Hub secret / Ingest device ID / Ingest interval | self-ingest 进 Token Monitor 原生總量。 |

## 注意

- 外掛後端以 OS 用户権限跑在 Token Monitor 所在機器；需網路可達各 gufo port。
- gufo 計數器為自 gufo 啟動累計；gufo 重啟會归零（外掛會識別重啟並继续累加）。
- Plugin API 為實驗性（`tmApi: 1`）；未来 Token Monitor 更新可能需要外掛更新。

## 授權

MIT — 見 [LICENSE](LICENSE)。