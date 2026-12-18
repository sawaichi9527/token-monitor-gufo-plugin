# Gufo Monitor

[Token Monitor](https://github.com/Javis603/token-monitor) 플러그인으로, **gufo serve**(Strix Halo 추론 엔진) 인스턴스를 감시하여 Token Monitor 대시보드에 엔진 상태를 표시합니다.

gufo는 Token Monitor 내장 수집기에 포함되어 있지 않으므로, 이 플러그인이 그 공백을 메웁니다: 각 gufo 인스턴스의 Prometheus `/metrics`, `/slots`, `/v1/models`를 폴링하여 6개 카드의 실시간 패널을 그리고, 선택적으로 hub ingest API를 통해 엔진 사용량을 Token Monitor의 네이티브 합계에 보고합니다.

## 기능

- **Decode / Prefill tok/s** — EMA平滑이 아닌 실시간 율에 EMA平滑 및 물리 타당성 클램프 적용; 3-state idle 의미(live → 마지막 값 고정 → 0);
- **Queue depth** — `llamacpp:requests_deferred` 및 in-flight 수;
- **TTFT ms** — gufo histogram의 롤링 윈도 mean, p50, p95, p99(기본 6시간, 설정 가능; 0 = lifetime; 공백 정렬 필드);
- **Cache hit %** — 롤링 윈도 prefix-cache 적중률(소수 1자리; 기본 6시간, 설정 가능; 0 = lifetime);
- **Slots** — active/total session 및 slot별 생성 token 상세;
- **적응형 폴링** — idle 간격 설정 가능; 활동 감지 시 즉시 1s로 전환; 활동 종료 후 fast 폴링을 약 idle 간격만큼 유지한 뒤 demote;
- **Self-ingest** — 선택적으로 가상 디바이스 레코드를 Token Monitor hub에 POST하여 네이티브 TOTAL TOKENS에 gufo 엔진 사용량 포함;
- **i18n** — 영어 및 번체 중국어, App 언어를 따름;
- 다중 인스턴스: 여러 gufo 서비스(다른 모델/port)를 나란히 감시.

## 설치

사용자 정의 catalog(권장, 업데이트 수신):

1. Token Monitor → Settings → Plugins → Discover → More actions → Custom catalog sources;
2. `https://raw.githubusercontent.com/sawaichi9527/token-monitor-gufo-plugin/main/catalog.json` 추가;
3. 해당 소스에서 **Gufo Monitor** 설치.

또는 수동: `dist/gufo-monitor-1.1.1.tmplugin` 다운로드(Install from file), 또는 `plugin/` 폴더 import.

## 설정

| 설정 | 의미 |
|---|---|
| Gufo base URLs | gufo 서비스당 하나, 쉼표/줄바꿈 구분. 예: `http://127.0.0.1:1934,http://127.0.0.1:1935`. gufo는 auth가 없으므로 방화벽/리버스 프록시 확인. |
| Idle poll interval (seconds) | idle 상태 폴링 간격; 활동 시 1s; 0 = 항상 1s. |
| Speed smoothing time constant | EMA τ(초); 0 = 평활화 끄기. |
| Show raw /metrics dump | 디버그 서랍: 원시 Prometheus 샘플 나열. |
| Publish usage to hub / Hub URL / Hub secret / Ingest device ID / Ingest interval | Token Monitor 네이티브 합계로 self-ingest. |

## 참고

- 플러그인 백엔드는 Token Monitor가 실행되는 머신의 OS 사용자 권한으로 동작; 각 gufo port에 네트워크 도달 필요.
- gufo 카운터는 gufo 시작 이후 누적; gufo 재시작 시 초기화(플러그인이 감지하고 계속 누적).
- Plugin API는 실험적(`tmApi: 1`); 미래 Token Monitor 업데이트에 따라 플러그인 업데이트가 필요할 수 있음.

## 라이선스

MIT — [LICENSE](LICENSE) 참조.