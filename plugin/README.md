# Gufo Monitor（token-monitor 外掛）

監控一個或多個 `gufo serve` 实例（不同模型、不同 port）的即時狀態：

- **Decode / Prefill tok/s**：优先用 gufo `/metrics` 回报的速度 gauge；没有时以 token 计数器的差分推算（每轮询窗口）
- **Token 用量**：prompt / generated / cached token 累计值与快取命中率
- **Queue depth、TTFT（平均）**：来自 gufo 的 Prometheus 指标（`gufo_time_to_first_token_seconds` 等）
- **Slots**：每个 session 的状态与已生成 token 数（`/slots`）
- **模型/版本信息**：`/props`

## 安装

1. 打开 token-monitor → **Settings → Plugins**
2. **Import folder** 选择本资料夹（`gufo-monitor-plugin/`）
3. 检视 trusted-code 警告后选 **Trust, install and enable**
4. 打开 **Gufo Monitor** 页面（主页或独立 page 均可）

## 设定

在插件 settings 填入：

| 字段 | 说明 |
|---|---|
| Gufo base URLs | 每个 gufo 服务一行（或逗号/分号分隔），例如 `http://192.168.1.50:8080` 与 `http://192.168.1.50:8081`。最多 8 个 |
| Poll interval | 轮询秒数（2–60，预设 5） |
| Show raw /metrics dump | 在每个目标底部显示原始 Prometheus 样张，用来核对指标名称 |

## 注意事项

- **外掛 backend 跑在使用端**（安装 token-monitor 的机器），不在推理机上。请确认使用端可连到推理机的 gufo port。
- **Gufo 无 auth**，预设只监听 `127.0.0.1`；docker 部署若 expose 到 LAN，建议防火墙只开放给使用端，或前面加反向代理。
- 指标名称候选清单写在 `backend.cjs` 顶部（`PROMPT_TOKENS`、`GENERATED_TOKENS` 等）。gufo 各版本的 llama-server 指标命名可能不同；若某栏位一直是「—」，打开 raw dump 对照实际名称后补进对应清单。
- 外掛 API 为实验性（`tmApi: 1`），token-monitor 升级后若失效请检查 release notes。

## 部署定案（gorgon halo，2026-12-10）

- **拓扑**：推理端（gorgon halo）自己 host hub、外掛自己回報（self-ingest）；使用端**不** connect hub。
- **hub**：widget → Settings → Multi-device Sync → Host hub on this device（node-hub，port 17321，secret 已設）。
- **外掛設定**：`ingestEnabled` 開、`hubUrl` = `http://127.0.0.1:17321`、`hubSecret` = hub secret、`ingestDeviceId` = `gufo-engine`。
- **gufoUrls**：`http://127.0.0.1:1934,http://127.0.0.1:1935`（直讀 gufo，無 auth；不經 litellm）。
- **效果**：原生 TOTAL 聚合＝本機工具（LM Studio）＋ gufo-engine 虛擬裝置（clients/models 分記 gufo-35b、gufo-27b）。

### 已接受的取捨（design decisions）

1. **gufo-engine 計數只從外掛啟動後開始累加**：外掛以 delta 方式累計，安裝前的當日用量不在內；gufo 容器重啟會使計數器歸零（外掛會自動識別並把新值計為新用量，不報錯）。
2. **服務中斷即失續**：gufo 或 token-monitor 停掉期間没有回報；state 檔（`gufo-ingest-state.json`）保存在外掛 dataDirectory，重啟後继续累加，但中斷期間的用量不会回填。
3. **使用端用量不在本 hub 内**：使用端 DSH 的 client 視角用量属于使用端那台機器的 token-monitor；若将来要让推理端看到，再考慮 Connect to Hub（代價是與 gufo-engine 計數重複計數同一批請求）。
4. **引擎視角健康度**（decode/prefill、cache hit、queue、slots、TTFT）一律以外掛面板為準；原生 TOTAL 只负责「有没有在跑、跑了多少」的聚合。

## 打包分发（选用）

在 token-monitor 仓库根目录执行：

```sh
node scripts/build-plugin-package.js /path/to/gufo-monitor-plugin /path/to/gufo-monitor.tmplugin
```