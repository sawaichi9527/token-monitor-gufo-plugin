# Changelog

## 1.1.3

高キャッシュ・短バースト時のスループット精度。

- decode/prefill レートを wall-clock ではなくエンジンの有効処理時間を分母に変更（Δtokens / Δ`prompt_seconds_total`、Δ`tokens_predicted_total` / Δ`tokens_predicted_seconds_total`）。idle ポーリング間に落ちた短い生成バーストが希釈・非表示にならなくなりました。カウンタがない場合は wall-time にフォールバック。
- slots の「最終アクティブ」を token カウンタの増加で更新するよう変更（`/slots` サンプルが短い in-flight 窓を逃しても反映）。
- レートの tooltip に基準（active-time / wall-time）を表示。

## 1.1.2

ドキュメント/メタデータ同期リリース: 6 言語 README/CHANGELOG、セルフホスト catalog パッケージング、リポジトリ表紙の二言語化。ランタイム変更なし。

## 1.1.1

初公開リリース。

- gufo serve インスタンスの6カードライブパネル: decode/prefill tok/s（EMA 平滑化、3 状態 idle 语义）、queue depth、TTFT mean/p50/p95/p99（ms、整列フィールド）、cache hit %、slots。
- 適応型ポーリング: 設定可能な idle 間隔; アクティビティで即座に 1s へ; 時間ベースのヒステリシスで idle 間隔へ復帰。
- エンジン使用量の self-ingest を Token Monitor ネイティブ合計へ（hub `/api/ingest`）。
- マルチインスタンス監視; 英語と繁体字中国語 UI、App の言語に追随。