# Gufo Monitor

Plugin para [Token Monitor](https://github.com/Javis603/token-monitor) que monitoriza instâncias **gufo serve** (motor de inferência Strix Halo) e mostra o estado do motor no painel do Token Monitor.

O gufo não está incluído nos coletores integrados do Token Monitor, por isso este plugin preenche essa lacuna: consulta os endpoints Prometheus `/metrics`, `/slots` e `/v1/models` de cada instância gufo e desenha um painel ao vivo de seis cartões, opcionalmente publicando o uso do motor de volta nos totais nativos do Token Monitor via hub ingest API.

## Recursos

- **Decode / Prefill tok/s** — taxas ao vivo com suavização EMA e limites de plausibilidade física; semântica idle em três estados (live → último valor congelado → 0);
- **Queue depth** — `llamacpp:requests_deferred` mais contagem in-flight;
- **TTFT ms** — mean, p50, p95, p99 em janela móvel do histograma gufo (padrão 6h, configurável; 0 = lifetime; campos alinhados com espaços);
- **Cache hit %** — taxa de prefix-cache em janela móvel (uma casa decimal; padrão 6h, configurável; 0 = lifetime);
- **Slots** — sessões active/total com detalhe de tokens gerados por slot;
- **Polling adaptativo** — intervalo idle configurável; qualquer atividade muda imediatamente para 1s; após a atividade cessar, o polling rápido é mantido por ~o intervalo idle e depois reduz;
- **Self-ingest** — opcionalmente envia um registro de dispositivo sintético ao hub do Token Monitor para incluir o uso do motor nos TOTAIS nativos;
- **i18n** — inglês e chinês tradicional, seguindo o idioma do App;
- Multi-instância: monitorar vários serviços gufo (modelos/portas diferentes) lado a lado.

## Instalação

Via catálogo personalizado (recomendado, recebe atualizações):

1. Token Monitor → Settings → Plugins → Discover → More actions → Custom catalog sources;
2. Adicionar `https://raw.githubusercontent.com/sawaichi9527/token-monitor-gufo-plugin/main/catalog.json`;
3. Instalar **Gufo Monitor** a partir dessa fonte.

Ou manualmente: baixar `dist/gufo-monitor-1.1.1.tmplugin` (Install from file) ou importar a pasta `plugin/`.

## Configuração

| Configuração | Significado |
|---|---|
| Gufo base URLs | Uma entrada por serviço gufo, separada por vírgula/quebra de linha, ex.: `http://127.0.0.1:1934,http://127.0.0.1:1935`. gufo não tem auth; verifique firewall/reverse proxy. |
| Idle poll interval (seconds) | Intervalo de polling em idle; atividade muda para 1s; 0 = sempre 1s. |
| Speed smoothing time constant | τ da EMA em segundos; 0 desativa a suavização. |
| Show raw /metrics dump | Gaveta de depuração com as amostras Prometheus brutas. |
| Publish usage to hub / Hub URL / Hub secret / Ingest device ID / Ingest interval | Self-ingest nos totais nativos do Token Monitor. |

## Notas

- O backend do plugin roda com as permissões do usuário OS na máquina onde o Token Monitor roda; precisa de alcance de rede até cada porta gufo.
- Os contadores do gufo são cumulativos desde o início do gufo; reiniciar o gufo os zera (o plugin detecta o reset e continua acumulando).
- A Plugin API é experimental (`tmApi: 1`); futuras atualizações do Token Monitor podem exigir atualizações do plugin.

## Licença

MIT — ver [LICENSE](LICENSE).