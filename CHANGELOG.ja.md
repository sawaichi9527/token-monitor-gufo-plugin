# Changelog

## 1.1.2

ドキュメント/メタデータ同期リリース: 6 言語 README/CHANGELOG、セルフホスト catalog パッケージング、リポジトリ表紙の二言語化。ランタイム変更なし。

## 1.1.1

初公開リリース。

- gufo serve インスタンスの6カードライブパネル: decode/prefill tok/s（EMA 平滑化、3 状態 idle 语义）、queue depth、TTFT mean/p50/p95/p99（ms、整列フィールド）、cache hit %、slots。
- 適応型ポーリング: 設定可能な idle 間隔; アクティビティで即座に 1s へ; 時間ベースのヒステリシスで idle 間隔へ復帰。
- エンジン使用量の self-ingest を Token Monitor ネイティブ合計へ（hub `/api/ingest`）。
- マルチインスタンス監視; 英語と繁体字中国語 UI、App の言語に追随。