# Gufo Monitor

[Token Monitor](https://github.com/Javis603/token-monitor)  プラグインで、**gufo serve**（Strix Halo 推論エンジン）インスタンスを監視し、Token Monitor のパネルにエンジン状態を表示します。

gufo は Token Monitor 組み込みコレクターに含まれていないため、このプラグインがそのギャップを埋めます: 各 gufo インスタンスの Prometheus `/metrics`、`/slots`、`/v1/models` をポーリングし、6 カードのライブパネルを描画します。オプションで hub ingest API 経由でエンジン使用量を Token Monitor のネイティブ合計に報告することもできます。

## 機能

- **Decode / Prefill tok/s** — EMA 平滑化と物理妥当性クランプ付きライブレート; 3 状態 idle 语义(live → 最終値固定 → 0);
- **Queue depth** — `llamacpp:requests_deferred` と in-flight 数;
- **TTFT ms** — gufo histogram のローリングウィンドウ mean、p50、p95、p99（既定 6 時間、設定可能; 0 = lifetime; スペース整列フィールド）;
- **Cache hit %** — ローリングウィンドウ prefix-cache 命中率（小数 1 位; 既定 6 時間, 設定可能; 0 = lifetime）;
- **Slots** — active/total session と slot 毎の生成 token 詳細;
- **適応型ポーリング** — idle 間隔は設定可能; アクティビティ検出で即座に 1s へ切替; アクティビティ停止後、fast ポーリングを約 idle 間隔だけ保持してから降格;
- **Self-ingest** — オプションで仮想デバイスレコードを Token Monitor hub へ POST し、ネイティブ TOTAL TOKENS に gufo エンジン使用量を含む;
- **i18n** — 英語と繁体字中国語、App の言語に追随;
- マルチインスタンス: 複数の gufo サービス（異なるモデル/port）を並列監視。

## インストール

カスタム catalog（推奨、アップデート受信）:

1. Token Monitor → Settings → Plugins → Discover → More actions → Custom catalog sources;
2. `https://raw.githubusercontent.com/sawaichi9527/token-monitor-gufo-plugin/main/catalog.json` を追加;
3. そのソースから **Gufo Monitor** をインストール。

または手動: `dist/gufo-monitor-1.1.1.tmplugin` をダウンロード（Install from file）、または `plugin/` フォルダを import。

## 設定

| 設定 | 意味 |
|---|---|
| Gufo base URLs | gufo サービスにつき 1 件、カンマ/改行区切り。例: `http://127.0.0.1:1934,http://127.0.0.1:1935`。gufo に auth はないためファイアウォール/リバースプロキシを確認。 |
| Idle poll interval (seconds) | idle 状態のポーリング間隔; アクティビティ時 1s; 0 = 常に 1s。 |
| Speed smoothing time constant | EMA τ（秒）; 0 = 平滑化オフ。 |
| Show raw /metrics dump | デバッグドロワー: 生 Prometheus サンプルの一覧。 |
| Publish usage to hub / Hub URL / Hub secret / Ingest device ID / Ingest interval | Token Monitor ネイティブ合計への self-ingest。 |

## 注意

- プラグインバックエンドは Token Monitor が実行されるマシンの OS ユーザー権限で動作; 各 gufo port へのネットワーク到達が必要。
- gufo カウンタは gufo 開始以降の累計; gufo 再起動でリセット（プラグインはリセットを検知し継続的に累積）。
- Plugin API は実験的（`tmApi: 1`）; 将来の Token Monitor アップデートでプラグイン更新が必要になる可能性あり。

## ライセンス

MIT — [LICENSE](LICENSE) 参照。