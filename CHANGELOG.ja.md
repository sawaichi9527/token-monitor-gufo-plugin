# Changelog

## 1.2.1

Cache hit カードが lifetime 累計ではなくローリングウィンドウ統計を表示するようになりました。

- 新設定 `cacheWindowMinutes`（既定 360 分＝6 時間; 0 = lifetime 累計; 範囲 0–1440）。柔軟性のため `ttftWindowMinutes` と分離; TTFT と cache hit を意味のある形で並べて比較するには同じ値に設定してください。
- 同じカード、同じ値（小数 1 位の命中率）; tooltip に有効なウィンドウとウィンドウ内の input/cached/output カウントを表示。
- ウィンドウはプラグイン開始または gufo 再起動から蓄積されます。

## 1.2.0

TTFT カードが lifetime 累計ではなくローリングウィンドウ統計を表示するようになりました。

- 新設定 `ttftWindowMinutes`（既定 360 分＝6 時間; 0 = lifetime 累計; 範囲 0–1440）。ウィンドウはプラグイン開始または gufo 再起動から蓄積され、それ以前の履歴は復元できません。
- 同じカード、同じ 4 値（mean,p50,p95,p99）; tooltip に有効なウィンドウを表示。

## 1.1.4

active-time 変更後の表示調整。

- 1 ポーリングあたり 20 token 未満の小さなバーストで decode/prefill カードが点滅しなくなりました。active-time 分母では keepalive ping（約 0.2 秒で 5〜16 token）が高い tok/s を算出してしきい値を超えてしまうためです。
- 実際のバーストはゼロからの高速アタックで即座に表示されるようになりました（EMA で数秒かけてしきい値を超えるのを待たない）。減衰は引き続き緩やかです。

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