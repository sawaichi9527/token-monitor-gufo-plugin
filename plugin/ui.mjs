// Gufo Monitor plugin UI (tmApi: 1).
//
// Renders live snapshots published by backend.cjs via ctx.backend.subscribe
// (the latest value is replayed on subscribe, then updated on each publish).
// One section per configured gufo target (multiple models on different ports).
//
// i18n: UI strings come from I18N below; the active locale is resolved from
// the host (app.context / ctx.app) with navigator.language as fallback, so
// the panel follows the App language (zh-TW when the App is 繁體中文).

const STALE_AFTER_MS = 30000;

const I18N = {
  en: {
    waitingFirst: 'Waiting for first poll…',
    noUrls: 'No gufo URLs configured — open plugin settings.',
    online: 'online',
    onlineNoMetrics: 'online, but no metrics parsed',
    unreachable: 'unreachable: {err}',
    degraded: 'degraded: {reasons}',
    checkUrlsHint:
      'Check the "Gufo base URLs" setting and that this machine can reach each port (gufo listens on 127.0.0.1 by default and has no auth).',
    lblDecode: 'Decode tok/s',
    lblPrefill: 'Prefill tok/s',
    lblQueue: 'Queue depth',
    lblTtft: 'TTFT ms',
    lblCache: 'Cache hit %',
    lblSlots: 'Slots',
    decodeHintLive: 'EMA-smoothed; instantaneous {v} tok/s over {w}s ({b})',
    basisActive: 'active-time basis',
    basisWall: 'wall-time basis',
    idleRecent: 'idle {s}s ago; showing last live {v} tok/s',
    idleLong: 'idle; last live {v} tok/s ({s}s ago)',
    cumNote: 'cumulative since gufo start; ',
    decodeHintReported: 'gufo-reported speed (last active window)',
    decodeHintNone: 'no matching metric found — check raw dump',
    prefillHintLive: 'EMA-smoothed; instantaneous {v} tok/s ({b})',
    prefillHintReported: 'gufo-reported (window delta looked implausible or idle)',
    prefillHintIdle: 'prompt tokens processed per second',
    queueHintIdle: 'requests waiting for a session',
    queueHintLive: 'waiting · {n} in flight',
    ttftHint:
      'format: mean,p50,p95,p99 in milliseconds, fields padded to 4 chars; {win}; time to first generated token',
    ttftWindowLifetime: 'lifetime (cumulative since gufo start)',
    ttftWindowLast: 'rolling window: last {w}',
    cacheTip:
      'cache hit = cached / total input\nInput {i} (new {n} + cached {c})\nOutput {o}',
    slotsTipBase: 'per-session status from /slots',
    slotsActive: 'active: {list}',
    slotsIdle: 'all sessions idle',
    slotsLastActive: 'last active {s}s ago',
    slotsUnknown: 'unrecognized shape: {p}',
    slotsUnavail: 'unavailable: {e}',
    rawSummary: 'Raw /metrics ({n} metric names)',
    backendUnavail: 'Backend unavailable: {e}',
    reasonNoMetrics: 'no known metrics matched — check raw dump',
    reasonSlotsFail: 'slots endpoint failed',
    reasonNoModelName: 'model name unavailable (/v1/models)',
    reasonStale: 'data stale (>30s)',
    buildLabel: 'build {b}',
  },
  'zh-TW': {
    waitingFirst: '等待首次輪詢…',
    noUrls: '未設定 gufo URL — 請開啟外掛設定。',
    online: '在線',
    onlineNoMetrics: '在線，但指標解析不到',
    unreachable: '無法連線：{err}',
    degraded: '降級：{reasons}',
    checkUrlsHint:
      '請檢查「Gufo 基礎 URL」設定，以及本機是否連得到各 port（gufo 預設只聽 127.0.0.1 且無 auth）。',
    lblDecode: '解碼 tok/s',
    lblPrefill: '預填 tok/s',
    lblQueue: '佇列深度',
    lblTtft: '首字延遲 ms',
    lblCache: '快取命中 %',
    lblSlots: '工作槽',
    decodeHintLive: 'EMA 平滑；瞬時 {v} tok/s（視窗 {w} 秒，{b}）',
    basisActive: '有效處理時間基準',
    basisWall: '實際經過時間基準',
    idleRecent: '閒置 {s} 秒；顯示最後瞬時 {v} tok/s',
    idleLong: '閒置；最後瞬時 {v} tok/s（{s} 秒前）',
    cumNote: '自 gufo 啟動累計；',
    decodeHintReported: 'gufo 自報速度（最後活動視窗）',
    decodeHintNone: '找不到相符指標 — 請查看 raw dump',
    prefillHintLive: 'EMA 平滑；瞬時 {v} tok/s（{b}）',
    prefillHintReported: 'gufo 自報（視窗差值異常或閒置）',
    prefillHintIdle: '每秒處理的 prompt token',
    queueHintIdle: '等待 session 的請求數',
    queueHintLive: '等待中 · {n} 處理中',
    ttftHint: '格式：mean,p50,p95,p99（毫秒，欄位對齊 4 字元）；{win}；首個生成 token 之前的時間',
    ttftWindowLifetime: '全生命週期（自 gufo 啟動累計）',
    ttftWindowLast: '滾動窗口：最近 {w}',
    cacheTip:
      '快取命中 = cached / 總輸入\nInput {i}（新 {n} + cached {c}）\nOutput {o}',
    slotsTipBase: '各 session 狀態（/slots）',
    slotsActive: '活躍：{list}',
    slotsIdle: '全部 session 閒置',
    slotsLastActive: '上次活躍於 {s} 秒前',
    slotsUnknown: '無法識別的形狀：{p}',
    slotsUnavail: '無法取得：{e}',
    rawSummary: '原始 /metrics（{n} 個指標名稱）',
    backendUnavail: '後端無法使用：{e}',
    reasonNoMetrics: '沒有相符的已知指標 — 請查看 raw dump',
    reasonSlotsFail: 'slots 端點失敗',
    reasonNoModelName: '模型名無法取得（/v1/models）',
    reasonStale: '數據停滯（>30 秒）',
    buildLabel: '版本 {b}',
  },
};

let currentLocale = 'en';

function t(key, vars) {
  const table = I18N[currentLocale] || I18N.en;
  let text = table[key] || I18N.en[key] || key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.split(`{${k}}`).join(String(v));
    }
  }
  return text;
}

function normalizeLocale(value) {
  const s = String(value || '').toLowerCase();
  if (!s) return 'en';
  if (s.startsWith('zh-tw') || s.startsWith('zh-hant') || s.startsWith('zh-hk') || s.startsWith('zh-mo')) {
    return 'zh-TW';
  }
  if (s.startsWith('zh')) return 'zh-TW'; // simplified falls back to the TW dictionary
  return 'en';
}

// Resolve the App language: prefer host-provided context, then ctx.app,
// then the renderer's own language as a last resort.
async function detectLocale(ctx) {
  const sources = [];
  try {
    const appContext = await ctx.host.call('app.context');
    if (appContext && typeof appContext === 'object') sources.push(appContext);
  } catch {
    // app.context not exposed
  }
  try {
    if (ctx.app && typeof ctx.app === 'object') sources.push(ctx.app);
  } catch {
    // ctx.app not exposed
  }
  for (const src of sources) {
    for (const key of ['locale', 'appLocale', 'uiLocale', 'language']) {
      const value = src[key];
      if (typeof value === 'string' && value) return normalizeLocale(value);
      if (value && typeof value === 'object') {
        for (const sub of ['id', 'code', 'tag']) {
          if (typeof value[sub] === 'string' && value[sub]) return normalizeLocale(value[sub]);
        }
      }
    }
  }
  try {
    if (document.documentElement && document.documentElement.lang) {
      return normalizeLocale(document.documentElement.lang);
    }
  } catch {
    // no DOM
  }
  return normalizeLocale(typeof navigator !== 'undefined' ? navigator.language : 'en');
}

function fmt(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return Number(value).toFixed(digits);
}

function fmtInt(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return Math.round(value).toLocaleString('en-US');
}

// Compact display: >=1e6 -> M, >=1e3 -> K, one decimal with trailing .0 trimmed.
function fmtCompact(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const trim = (n) => {
    const s = n.toFixed(1);
    return s.endsWith('.0') ? s.slice(0, -2) : s;
  };
  if (abs >= 1e6) return `${trim(value / 1e6)}M`;
  if (abs >= 1e3) return `${trim(value / 1e3)}K`;
  return String(Math.round(value));
}

// Reduce a full GGUF path to a short display name: basename, drop quantization
// / split / filler tags (e.g. "-abliterated-UD-Q4_K_XL-00001-of-00002"), then
// truncate with an ellipsis when still too long. Full path stays in `title`.
function shortModelName(raw) {
  let name = String(raw).replace(/[\\/]+$/, '').split(/[\\/]/).pop() || String(raw);
  name = name.replace(/\.gguf$/i, '');
  const kept = name
    .split('-')
    .filter(
      (p) =>
        p &&
        !/^(abliterated|instruct|chat|UD|OF|0000\d)$/i.test(p) &&
        !/^(Q\d|IQ\d|F16|BF16|Q[2-8](_K_[A-Z0-9]+)*)$/i.test(p) &&
        !/^\d{5}(-of-\d{5})?$/i.test(p),
    )
    .join('-');
  const out = kept || name;
  return out.length > 32 ? `${out.slice(0, 31)}…` : out;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Degraded reasons for an online target; any non-empty list means the
// status dot goes yellow instead of green.
function degradedReasons(target, lastTs, now) {
  const reasons = [];
  if (!target.ok) return reasons;
  const c = target.counters || {};
  const values = [
    c.promptTokens,
    c.generatedTokens,
    c.cachedTokens,
    c.decodeSpeedReported,
    c.prefillSpeedReported,
    c.queueDepth,
    c.inFlight,
    c.ttftMeanSeconds,
  ];
  if (values.every((v) => v === null || v === undefined)) {
    reasons.push(t('reasonNoMetrics'));
  }
  if (target.slotsError) reasons.push(t('reasonSlotsFail'));
  if (!target.modelName) reasons.push(t('reasonNoModelName'));
  if (!lastTs || now - lastTs > 30000) reasons.push(t('reasonStale'));
  return reasons;
}

// Cards show label + value only; the explanatory hint moves to a hover
// tooltip (title attribute), same pattern as the full GGUF path. `sub`
// renders a small-font inline addition next to the value (same line, so the
// card height does not grow).
function card(label, value, hint, sub, valueCls) {
  const box = el('div', 'gm-card');
  if (hint) box.title = hint;
  const valueEl = el('div', valueCls ? `gm-card-value ${valueCls}` : 'gm-card-value', value);
  if (sub) valueEl.append(el('span', 'gm-card-sub', sub));
  box.append(el('div', 'gm-card-label', label), valueEl);
  return box;
}

// Render one target's data into `container` (a section element).
// `reasons` = degradedReasons(...) for this target/snapshot.
function renderTarget(container, target, showRaw, reasons) {
  container.textContent = '';

  // Header: served model name (from /v1/models) when available, else a
  // shortened GGUF basename; the base URL moves to the subline.
  const header = el('div', 'gm-target-header');
  // Status dot shares the header line: green online, yellow degraded
  // (online but degraded), red unreachable. Text stays in `title`.
  const dotState = !target.ok ? 'err' : reasons.length ? 'warn' : 'ok';
  const dot = el('span', `gm-dot gm-dot-${dotState}`, undefined);
  dot.title = !target.ok
    ? t('unreachable', { err: target.error || 'unknown error' })
    : dotState === 'ok'
      ? t('online')
      : t('degraded', { reasons: reasons.join('; ') });
  header.append(dot);
  const displayName =
    target.modelName ||
    (target.props && target.props.model ? shortModelName(target.props.model) : null) ||
    target.base;
  const titleEl = el('span', 'gm-target-title', displayName);
  if (target.props && target.props.model) {
    titleEl.title = target.props.model; // full GGUF path on hover
  }
  header.append(titleEl);
  const subParts = [target.base];
  if (target.props && target.props.build) subParts.push(t('buildLabel', { b: target.props.build }));
  header.append(el('span', 'gm-target-sub', subParts.join(' · ')));
  container.append(header);

  // Error message row only when the target is unreachable.
  if (!target.ok) {
    container.append(
      el('div', 'gm-status gm-status-err', t('unreachable', { err: target.error || 'unknown error' })),
    );
    container.append(el('div', 'gm-hint', t('checkUrlsHint')));
    return;
  }

  const counters = target.counters || {};
  const rates = target.rates || {};

  const grid = el('div', 'gm-grid');

  // Speed card semantics:
  //   live (smoothed > 0.5)      -> show live rate
  //   idle <= 60s since activity -> show last live rate (context, tooltip says idle)
  //   idle > 60s                 -> show 0 (tooltip keeps the last live value)
  // This replaces the old "stale gufo gauge forever" fallback that made
  // idle cards look frozen at an old value.
  const IDLE_GRACE_S = 60;
  // Rates below this are keepalive pings / noise, not meaningful activity.
  const LIVE_MIN = 30;
  const idleAgo = Number.isFinite(target.lastActivityAgo) ? target.lastActivityAgo : null;
  const lastLive = target.lastLive || {};

  const smDecode = Number.isFinite(rates.decodeTokPerSecondSmoothed)
    ? rates.decodeTokPerSecondSmoothed
    : null;
  const liveDecode = smDecode !== null && smDecode > LIVE_MIN;
  let decodeValue;
  let decodeHint;
  if (liveDecode) {
    decodeValue = fmt(smDecode);
    decodeHint = t('decodeHintLive', {
      v: fmt(rates.decodeTokPerSecond),
      w: rates.windowSeconds ?? '—',
      b: t(rates.decodeBasis === 'active-time' ? 'basisActive' : 'basisWall'),
    });
  } else if (idleAgo !== null && idleAgo <= IDLE_GRACE_S) {
    decodeValue = Number.isFinite(lastLive.decode) ? fmt(lastLive.decode) : '—';
    decodeHint = t('idleRecent', { s: idleAgo, v: decodeValue });
  } else {
    decodeValue = '0';
    decodeHint = t('idleLong', {
      s: idleAgo === null ? '—' : idleAgo,
      v: Number.isFinite(lastLive.decode) ? fmt(lastLive.decode) : '—',
    });
  }
  grid.append(card(t('lblDecode'), decodeValue, decodeHint));

  const smPrefill = Number.isFinite(rates.prefillTokPerSecondSmoothed)
    ? rates.prefillTokPerSecondSmoothed
    : null;
  const livePrefill = smPrefill !== null && smPrefill > LIVE_MIN;
  let prefillValue;
  let prefillHint;
  if (livePrefill) {
    prefillValue = fmt(smPrefill, 0);
    prefillHint = t('prefillHintLive', {
      v: fmt(rates.prefillTokPerSecond, 0),
      b: t(rates.prefillBasis === 'active-time' ? 'basisActive' : 'basisWall'),
    });
  } else if (idleAgo !== null && idleAgo <= IDLE_GRACE_S) {
    prefillValue = Number.isFinite(lastLive.prefill) ? fmt(lastLive.prefill, 0) : '—';
    prefillHint = t('idleRecent', { s: idleAgo, v: prefillValue });
  } else {
    prefillValue = '0';
    prefillHint = t('idleLong', {
      s: idleAgo === null ? '—' : idleAgo,
      v: Number.isFinite(lastLive.prefill) ? fmt(lastLive.prefill, 0) : '—',
    });
  }
  grid.append(card(t('lblPrefill'), prefillValue, prefillHint));

  // Cache hit: engine-side health signal (community practice — absolute
  // input/output belong to the gateway/client side). Computed over the
  // cache-hit rolling window (target.cacheWindow) or lifetime when window = 0;
  // absolute counts stay in the hover tooltip in compact K/M form.
  const cw =
    target.cacheWindow && typeof target.cacheWindow === 'object' ? target.cacheWindow : null;
  const prompt = cw && Number.isFinite(cw.prompt) ? cw.prompt : counters.promptTokens;
  const generated = cw && Number.isFinite(cw.output) ? cw.output : counters.generatedTokens;
  const cached = cw && Number.isFinite(cw.cached) ? cw.cached : counters.cachedTokens;
  const inputTotal =
    (Number.isFinite(prompt) ? prompt : 0) + (Number.isFinite(cached) ? cached : 0);
  const hasCache = inputTotal > 0 && Number.isFinite(cached);
  const cacheWinMin =
    cw && Number.isFinite(cw.windowMinutes)
      ? cw.windowMinutes
      : Number.isFinite(target.cacheWindowMinutes)
        ? target.cacheWindowMinutes
        : null;
  const cacheWinText =
    cacheWinMin === null || cacheWinMin <= 0
      ? t('ttftWindowLifetime')
      : t('ttftWindowLast', {
          w: cacheWinMin % 60 === 0 ? `${cacheWinMin / 60}h` : `${cacheWinMin}min`,
        });
  grid.append(
    card(
      t('lblCache'),
      // 1 decimal: rounding to whole percent hides the difference between
      // 99.5% and a true 100% (fully-served-from-cache edge case).
      // Unit lives in the card label ("快取命中 %"), value stays bare.
      hasCache ? ((cached / inputTotal) * 100).toFixed(1) : '—',
      `${cacheWinText}; ` +
        t('cacheTip', {
          i: fmtCompact(inputTotal),
          n: fmtCompact(prompt),
          c: fmtCompact(cached),
          o: fmtCompact(generated),
        }),
    ),
  );

  // TTFT: unit lives in the card label ("首字延遲 ms"); the value line shows
  // mean,p50,p95,p99 at one uniform small size (no wrap, no height change);
  // the format explanation stays in the hover tooltip. Placed 4th.
  const ttftParts = [
    target.ttftMeanSeconds,
    target.ttftP50Seconds,
    target.ttftP95Seconds,
    target.ttftP99Seconds,
  ];
  // Milliseconds, fields space-padded to 4 chars (right-aligned) so small
  // values align ("1032, 973, 560") and 5–6 digit cold-request tails overflow
  // naturally instead of being truncated. Comma separator, no extra spaces.
  const fmtMsPadded = (v) => {
    if (!Number.isFinite(v)) return '   —';
    const s = String(Math.round(v * 1000));
    return s.length >= 4 ? s : ' '.repeat(4 - s.length) + s;
  };
  const ttftValues = ttftParts.every((v) => !Number.isFinite(v))
    ? '—'
    : ttftParts.map(fmtMsPadded).join(',');
  const winMin = Number.isFinite(target.ttftWindowMinutes)
    ? target.ttftWindowMinutes
    : null;
  const winText =
    winMin === null || winMin <= 0
      ? t('ttftWindowLifetime')
      : t('ttftWindowLast', {
          w: winMin % 60 === 0 ? `${winMin / 60}h` : `${winMin}min`,
        });
  grid.append(
    card(t('lblTtft'), ttftValues, t('ttftHint', { win: winText }), undefined, 'gm-card-value-tri'),
  );

  // Queue depth. Placed 5th in grid order.
  const inflightHint =
    target.inFlight === null || target.inFlight === undefined
      ? t('queueHintIdle')
      : t('queueHintLive', { n: target.inFlight });
  grid.append(
    card(
      t('lblQueue'),
      target.queueDepth === null || target.queueDepth === undefined ? '—' : String(target.queueDepth),
      inflightHint,
    ),
  );

  // Slots: active/total sessions; per-slot detail in the hover tooltip.
  let slotsValue = '—';
  let slotsTip = t('slotsTipBase');
  if (target.slots && !target.slots.unknownShape) {
    slotsValue = `${target.slots.active}/${target.slots.total}`;
    const active = (target.slots.slots || []).filter((s) => s.processing);
    slotsTip = active.length
      ? t('slotsActive', {
          list: active
            .map(
              (s) =>
                `#${s.id} ${s.state}${Number.isFinite(s.decoded) ? ` ${s.decoded}tok` : ''}`,
            )
            .join(', '),
        })
      : t('slotsIdle');
    if (!active.length && Number.isFinite(target.slotsLastActiveAgo)) {
      slotsTip += ` · ${t('slotsLastActive', { s: target.slotsLastActiveAgo })}`;
    }
  } else if (target.slots && target.slots.unknownShape) {
    slotsValue = '?';
    slotsTip = t('slotsUnknown', { p: target.slots.preview });
  } else if (target.slotsError) {
    slotsTip = t('slotsUnavail', { e: target.slotsError });
  }
  grid.append(card(t('lblSlots'), slotsValue, slotsTip));

  container.append(grid);

  if (showRaw && target.samples && target.samples.length) {
    const details = el('details', 'gm-raw');
    details.append(
      el(
        'summary',
        undefined,
        t('rawSummary', {
          n: target.metricNames ? target.metricNames.length : target.samples.length,
        }),
      ),
    );
    details.append(el('pre', undefined, target.samples.join('\n')));
    container.append(details);
  }
}

export function activate(ctx) {
  return {
    mount(container) {
      container.classList.add('gm-root');
      let closed = false;
      let unsubscribe = null;
      let lastData = null;
      let showRaw = false;
      let staleTimer = null;
      const sections = new Map(); // base -> section element (reused across renders)

      function render() {
        if (closed) return;
        container.textContent = '';
        sections.clear();
        if (!lastData) {
          container.append(el('div', 'gm-status', t('waitingFirst')));
          return;
        }
        const targets = lastData.targets || [];
        if (!targets.length) {
          container.append(el('div', 'gm-status gm-status-err', t('noUrls')));
          return;
        }
        const now = Date.now();
        const lastTs = lastData.ts;
        for (const target of targets) {
          const section = el('section', 'gm-target');
          renderTarget(section, target, showRaw, degradedReasons(target, lastTs, now));
          container.append(section);
          sections.set(target.base, section);
        }
      }

      // Re-read plugin settings and locale on every refresh cycle: the host
      // keeps mounted instances alive across page switches and does not
      // notify them of settings/language changes, so polling is the only way
      // to honor an uncheck or a language switch made elsewhere.
      async function refreshSettings() {
        try {
          const settings = await ctx.host.call('settings.get');
          if (closed) return;
          showRaw = Boolean(settings && settings.values && settings.values.showRaw);
        } catch {
          // Settings unavailable: keep the current value.
        }
        try {
          const locale = await detectLocale(ctx);
          if (closed) return;
          if (locale !== currentLocale) currentLocale = locale;
        } catch {
          // keep current locale
        }
      }

      void (async () => {
        currentLocale = await detectLocale(ctx);
        await refreshSettings();
        try {
          const stop = ctx.backend.subscribe((data) => {
            if (closed) return;
            lastData = data;
            render();
          });
          if (closed) stop();
          else unsubscribe = stop;
        } catch (error) {
          if (!closed) {
            container.textContent = '';
            container.append(
              el(
                'div',
                'gm-status gm-status-err',
                t('backendUnavail', { e: error && error.message ? error.message : error }),
              ),
            );
          }
        }
      })();

      // Keep the view honest even when no publish arrives (idle gufo, errors),
      // and re-read settings/locale so changes elsewhere take effect promptly.
      staleTimer = setInterval(() => {
        void refreshSettings().then(render);
      }, 5000);

      return {
        update() {
          void refreshSettings().then(render);
        },
        dispose() {
          closed = true;
          if (staleTimer) clearInterval(staleTimer);
          unsubscribe?.();
          container.classList.remove('gm-root');
        },
      };
    },
  };
}