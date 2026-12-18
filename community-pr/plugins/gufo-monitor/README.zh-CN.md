# Gufo Monitor

[Token Monitor](https://github.com/Javis603/token-monitor) 插件，监控 **gufo serve**（Strix Halo 推理引擎）实例，在 Token Monitor 面板显示引擎健康状态。

gufo 不在 Token Monitor 内建收集器清单里，本外挂补上这个缺口：轮询每个 gufo 实例的 Prometheus `/metrics`、`/slots` 与 `/v1/models`，绘制六卡实时面板，并可选地通过 hub ingest API 把引擎用量回报进 Token Monitor 原生总量。

## 功能

- **解码／预填 tok/s** — EMA 平滑实时速率＋物理合理性钳制；三态 idle 语义（live → 冻结最后值 → 0）；
- **队列深度** — `llamacpp:requests_deferred` ＋ in-flight 件数；
- **首字延迟 ms** — gufo histogram 的滚动窗口 mean、p50、p95、p99（可设，默认 6 小时；0 = 全生命周期累计；空格对齐字段）；
- **缓存命中 %** — 滚动窗口 prefix-cache 命中率（一位小数；可设，默认 6 小时；0 = 全生命周期累计）；
- **工作槽** — active/total session 与每 slot 已生成 token 明细；
- **自适应轮询** — idle 间隔可设；检测到活动立即切 1s；活动停止后 fast 轮询维持约 idle 间隔秒数再步降；
- **Self-ingest** — 可选把虚拟设备记录 POST 到 Token Monitor hub，让原生 TOTAL TOKENS 纳入 gufo 引擎用量；
- **i18n** — 英文、简体中文与繁体中文，跟随 App 语系；
- 多实例：同时监控多个 gufo 服务（不同模型/不同 port）。

## 安装

自定义 catalog（推荐，可取得更新）：

1. Token Monitor → Settings → Plugins → Discover → More actions → Custom catalog sources；
2. 加入 `https://raw.githubusercontent.com/sawaichi9527/token-monitor-gufo-plugin/main/catalog.json`；
3. 从该来源安装 **Gufo Monitor**。

或手动：下载 `dist/gufo-monitor-1.1.1.tmplugin`（Install from file），或直接 import `plugin/` 文件夹。

## 设置

| 设置 | 意义 |
|---|---|
| Gufo base URLs | 每个 gufo 服务一个，逗号/换行分隔，例如 `http://127.0.0.1:1934,http://127.0.0.1:1935`。gufo 无 auth，请确认防火墙/反向代理。 |
| Idle poll interval (seconds) | idle 状态轮询间隔；有活动切 1s；0 = 恒定 1s。 |
| Speed smoothing time constant | EMA τ（秒）；0 = 关闭平滑。 |
| Show raw /metrics dump | 除错抽屉，列出原始 Prometheus 样本。 |
| Publish usage to hub / Hub URL / Hub secret / Ingest device ID / Ingest interval | self-ingest 进 Token Monitor 原生总量。 |

## 注意

- 外挂后端以 OS 用户权限跑在 Token Monitor 所在机器；需网络可达各 gufo port。
- gufo 计数器为自 gufo 启动累计；gufo 重启会归零（外挂会识别重启并继续累加）。
- Plugin API 为实验性（`tmApi: 1`）；未来 Token Monitor 更新可能需要外挂更新。

## 授权

MIT — 见 [LICENSE](LICENSE)。