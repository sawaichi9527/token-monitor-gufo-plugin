// Gufo Monitor plugin backend (tmApi: 1).
//
// Polls one or more gufo serve instances (multiple models on different ports):
//   GET /metrics  Prometheus counters/gauges/histograms (llama-server family + gufo_*)
//   GET /slots    per-session status (JSON)
//   GET /props    running model/build info (JSON)
//
// It derives prefill/decode token rates from per-target counter deltas between
// polls and publishes one snapshot containing all targets via publish().
//
// Node built-ins only; no bundled dependencies required.

const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = {
  gufoUrls: 'http://127.0.0.1:8080',
  idlePollSec: 5,
  showRaw: false,
  // Hub ingest (option A): publish engine-side usage as a synthetic device
  // so token-monitor's native aggregate includes gufo tokens.
  ingestEnabled: false,
  hubUrl: '',
  hubSecret: '',
  ingestDeviceId: 'gufo-engine',
  ingestIntervalSec: 60,
  smoothingTauSec: 6,
  // TTFT rolling window in minutes (0 = lifetime cumulative since gufo start).
  ttftWindowMinutes: 360,
  // Cache-hit rolling window in minutes (0 = lifetime cumulative).
  cacheWindowMinutes: 360,
};

const PLUGIN_VERSION = '0.9.0';
const STATE_FILE = 'gufo-ingest-state.json';
const MAX_DAY_KEYS = 400;

// --- local-time day/month keys (device-local calendar, like official agents) ---
function pad2(n) {
  return String(n).padStart(2, '0');
}
function dayKeyOf(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function monthKeyOf(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

// Per-client daily buckets: { clients: { name: { days: { 'YYYY-MM-DD': {t,c,o} } } } }
// t = total input (new prompt + cached), c = cached, o = output.
function loadIngestState(dataDirectory) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dataDirectory, STATE_FILE), 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.clients) return parsed;
  } catch {
    // first run or unreadable: start fresh
  }
  return { clients: {} };
}

function saveIngestState(dataDirectory, state) {
  try {
    // Bound history: keep the newest MAX_DAY_KEYS day keys per client.
    for (const client of Object.values(state.clients)) {
      const keys = Object.keys(client.days || {}).sort();
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_DAY_KEYS))) {
        delete client.days[k];
      }
    }
    fs.writeFileSync(path.join(dataDirectory, STATE_FILE), JSON.stringify(state));
  } catch {
    // best effort; state loss only loses pre-restart accumulation
  }
}

function applyIngestDelta(state, client, delta, dayKey) {
  let entry = state.clients[client];
  if (!entry) entry = state.clients[client] = { days: {} };
  if (!entry.days) entry.days = {};
  let day = entry.days[dayKey];
  if (!day) day = entry.days[dayKey] = { t: 0, c: 0, o: 0 };
  day.t += delta.t;
  day.c += delta.c;
  day.o += delta.o;
}

function periodTotals(clientState, predicate) {
  const out = { t: 0, c: 0, o: 0 };
  for (const [key, day] of Object.entries((clientState && clientState.days) || {})) {
    if (predicate(key)) {
      out.t += day.t;
      out.c += day.c;
      out.o += day.o;
    }
  }
  return out;
}

function buildIngestRecord(state, settings) {
  const now = new Date();
  const dk = dayKeyOf(now);
  const mk = monthKeyOf(now);
  const clients = Object.keys(state.clients);
  const sumFor = (predicate) => {
    const totals = { t: 0, c: 0, o: 0 };
    const perClient = {};
    for (const name of clients) {
      const pt = periodTotals(state.clients[name], predicate);
      perClient[name] = pt;
      totals.t += pt.t;
      totals.c += pt.c;
      totals.o += pt.o;
    }
    return { totals, perClient };
  };
  const today = sumFor((k) => k === dk);
  const month = sumFor((k) => k.startsWith(mk));
  const allTime = sumFor(() => true);
  const mapOf = (perClient, field) => {
    const out = {};
    for (const [name, pt] of Object.entries(perClient)) out[name] = pt[field];
    return out;
  };
  const period = (agg) => ({
    capabilities: { tokenComponents: true },
    totalTokens: agg.totals.t,
    cacheReadTokens: agg.totals.c,
    outputTokens: agg.totals.o,
    clients: mapOf(agg.perClient, 't'),
    models: mapOf(agg.perClient, 't'),
    clientOutputs: mapOf(agg.perClient, 'o'),
    modelOutputs: mapOf(agg.perClient, 'o'),
    clientCacheReads: mapOf(agg.perClient, 'c'),
    modelCacheReads: mapOf(agg.perClient, 'c'),
  });
  const endsAtDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
  const endsAtMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();
  return {
    deviceId: settings.ingestDeviceId || DEFAULTS.ingestDeviceId,
    hostname: os.hostname(),
    platform: `${process.platform}-${process.arch}`,
    osName: os.type(),
    updatedAt: now.toISOString(),
    agentVersion: PLUGIN_VERSION,
    agentRuntime: 'gufo-monitor-plugin',
    trackedClients: clients,
    today: period(today),
    month: period(month),
    allTime: {
      totalTokens: allTime.totals.t,
      cacheReadTokens: allTime.totals.c,
      outputTokens: allTime.totals.o,
      clients: mapOf(allTime.perClient, 't'),
      models: mapOf(allTime.perClient, 't'),
    },
    periodWindows: {
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      today: { key: dk, endsAt: endsAtDay },
      month: { key: mk, endsAt: endsAtMonth },
    },
  };
}

const FETCH_TIMEOUT_MS = 4000;
const MAX_SAMPLES_PUBLISHED = 400;
const MAX_TARGETS = 8;

// Physical plausibility clamps for derived rates (Strix Halo measurements:
// decode ~80-130 tok/s per stream, a few hundred aggregate; prefill ~1.7k-3.3k).
// Values above these are counting artifacts and must not enter the smoother.
const DECODE_PLAUSIBLE_MAX = 800;
const PREFILL_PLAUSIBLE_MAX = 3500;

// Minimum rate (tok/s) that counts as meaningful activity. Real decode is
// 60-130 and prefill 500+; periodic tiny pings (5-16 tokens every ~30s from
// client keepalives) fall below this and must not reset idle state.
const MIN_LIVE_ACTIVITY = 30;

// Minimum tokens in a poll window for a rate to be shown as live. With the
// active-time denominator a tiny keepalive ping (5-16 tokens in ~0.2s) would
// compute a high tok/s and flash the card; real generation bursts are far
// larger, so sub-threshold token deltas are treated as idle for display.
const MIN_BURST_TOKENS = 20;

// ---------------------------------------------------------------------------
// Prometheus text parsing
// ---------------------------------------------------------------------------

// Parse Prometheus exposition text into a list of samples.
// Each sample: { key, name, labels, value, raw }. Histogram _bucket/_sum/_count
// and counters are all kept; interpretation happens in the derive step.
function parsePrometheus(text) {
  const samples = [];
  const seen = new Set();
  for (const line of String(text).split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{[^}]*\})?\s+(\S+)/);
    if (!match) continue;
    const value = Number(match[3]);
    if (!Number.isFinite(value)) continue;
    const key = match[0]; // full metric+labels line signature
    if (seen.has(key)) continue;
    seen.add(key);
    samples.push({
      key,
      name: match[1],
      labels: match[2] || '',
      value,
      raw: line,
    });
  }
  return samples;
}

// True for plain counter/gauge names (not histogram _bucket/_sum/_count parts).
function isCounterName(name) {
  return !/_(bucket|created|sum|count)$/.test(name);
}

// Sum every sample whose metric name matches the first matching regex
// (and optionally is not excluded by `exclude`). Returns null when nothing
// matches, so "missing" is never reported as 0.
function sumMatching(samples, regexes, exclude) {
  for (const re of regexes) {
    let total = 0;
    let found = false;
    for (const s of samples) {
      if (!isCounterName(s.name)) continue;
      if (!re.test(s.name)) continue;
      if (exclude && exclude.test(s.name)) continue;
      total += s.value;
      found = true;
    }
    if (found) return total;
  }
  return null;
}

// First gauge-like sample matching any regex (skips histogram parts).
function firstGauge(samples, regexes) {
  for (const re of regexes) {
    for (const s of samples) {
      if (!isCounterName(s.name)) continue;
      if (re.test(s.name)) return s.value;
    }
  }
  return null;
}

// Mean of a Prometheus histogram (base name without _sum/_count suffixes).
function histogramMean(samples, baseNames) {
  for (const base of baseNames) {
    let sum = null;
    let count = null;
    for (const s of samples) {
      if (s.name === base + '_sum') sum = s.value;
      if (s.name === base + '_count') count = s.value;
    }
    if (sum !== null && count !== null && count > 0) return sum / count;
  }
  return null;
}

// Approximate quantile from histogram buckets, linearly interpolated between
// bucket bounds (same idea as Prometheus histogram_quantile). Surfaces the
// tail (p50/p95) that a cumulative mean hides.
function histogramQuantile(samples, base, q) {
  const buckets = [];
  for (const s of samples) {
    const m = s.key.match(new RegExp(`^${base}_bucket\\{le="([^"]+)"\\}`));
    if (m) {
      buckets.push({
        le: m[1] === '+Inf' ? Number.POSITIVE_INFINITY : Number(m[1]),
        cum: s.value,
      });
    }
  }
  if (!buckets.length) return null;
  buckets.sort((a, b) => a.le - b.le);
  const total = buckets[buckets.length - 1].cum;
  if (!Number.isFinite(total) || total <= 0) return null;
  const target = q * total;
  let prevLe = 0;
  let prevCum = 0;
  for (const b of buckets) {
    if (b.cum >= target) {
      if (!Number.isFinite(b.le)) return prevLe;
      const span = b.le - prevLe;
      const need = target - prevCum;
      const denom = b.cum - prevCum;
      return denom > 0 ? prevLe + (span * need) / denom : prevLe;
    }
    prevLe = b.le;
    prevCum = b.cum;
  }
  const last = buckets[buckets.length - 1];
  return Number.isFinite(last.le) ? last.le : null;
}

// Extract the raw TTFT histogram (ordered bucket bounds + cumulative counts,
// sum, count). Returns null when no TTFT histogram is present.
function extractTtftHistogram(samples) {
  for (const base of TTFT_HISTOGRAMS) {
    const buckets = [];
    let sum = null;
    let count = null;
    const re = new RegExp(`^${base}_bucket\\{le="([^"]+)"\\}`);
    for (const s of samples) {
      if (s.name === `${base}_sum`) sum = s.value;
      else if (s.name === `${base}_count`) count = s.value;
      else {
        const m = s.key.match(re);
        if (m) {
          buckets.push({
            le: m[1] === '+Inf' ? Number.POSITIVE_INFINITY : Number(m[1]),
            cum: s.value,
          });
        }
      }
    }
    if (buckets.length) {
      buckets.sort((a, b) => a.le - b.le);
      return {
        les: buckets.map((b) => b.le),
        buckets: buckets.map((b) => b.cum),
        sum: Number.isFinite(sum) ? sum : 0,
        count: Number.isFinite(count) ? count : 0,
      };
    }
  }
  return null;
}

// Quantile from cumulative bucket counts aligned with sorted bounds.
function quantileFromCumulative(cum, les, q) {
  if (!cum.length) return null;
  const total = cum[cum.length - 1];
  if (!(total > 0)) return null;
  const target = q * total;
  let prevLe = 0;
  let prevCum = 0;
  for (let i = 0; i < cum.length; i++) {
    if (cum[i] >= target) {
      const le = les[i];
      if (!Number.isFinite(le)) return prevLe;
      const span = le - prevLe;
      const need = target - prevCum;
      const denom = cum[i] - prevCum;
      return denom > 0 ? prevLe + (span * need) / denom : prevLe;
    }
    prevLe = les[i];
    prevCum = cum[i];
  }
  const lastLe = les[les.length - 1];
  return Number.isFinite(lastLe) ? lastLe : null;
}

function ttftValuesFromCumulative(les, cum, sum, count) {
  if (!(count > 0)) return { mean: null, p50: null, p95: null, p99: null, count: 0 };
  return {
    mean: sum / count,
    p50: quantileFromCumulative(cum, les, 0.5),
    p95: quantileFromCumulative(cum, les, 0.95),
    p99: quantileFromCumulative(cum, les, 0.99),
    count,
  };
}

// ---------------------------------------------------------------------------
// Metric-name candidates.
//
// gufo exports llama-server's Prometheus counters plus gufo_* histograms
// (gufo_time_to_first_token_seconds, gufo_request_queue_seconds). Exact llama
// family names vary by gufo build, so each quantity tries several patterns.
// If a field stays "—" while the raw dump shows a similarly-named metric,
// add that name to the corresponding list below.
// ---------------------------------------------------------------------------

// Newly processed prompt tokens. gufo (llama.cpp family) names this
// `llamacpp:prompt_tokens_total` and keeps cache hits in a SEPARATE
// `llamacpp:prompt_tokens_cached_total`, so exclude "cached" here.
const PROMPT_TOKENS = [
  /^llamacpp:prompt_tokens_total$/,
  /^prompt_tokens(_total)?$/,
  /^.*prompt_tokens_total$/,
];
const PROMPT_EXCLUDE = /cached/i;
const GENERATED_TOKENS = [
  /^tokens_predicted(_total)?$/,
  /^llama:tokens_predicted_total$/,
  /^predicted_tokens(_total)?$/,
  /^tokens_generated(_total)?$/,
  /^generation_tokens(_total)?$/,
  /^slz_tokens_predicted.*$/,
  /^.*tokens.*(predicted|generated|output|completion).*$/,
];
const CACHED_TOKENS = [
  /^llamacpp:prompt_tokens_cached_total$/,
  /^.*prompt_tokens_cached_total$/,
  /^.*cache.*(hit|reuse).*tokens?(_total)?$/,
  /^cached_prompt_tokens(_total)?$/,
  /^.*cache_n.*$/,
];
const DECODE_SPEED_GAUGE = [
  /predicted_tokens_seconds$/,
  /tokens?_per_second/,
  /tok(_|s)?_per_(s|sec)/,
  /decode.*speed/i,
  /generation.*speed/i,
];
const PREFILL_SPEED_GAUGE = [
  /prompt_tokens_seconds$/,
  /prompt.*tokens?_per_second/,
  /prefill.*speed/i,
  /pp.*tok(_|s)?_per/,
];
// gufo/llama.cpp: `llamacpp:requests_deferred` = waiting for a session;
// `llamacpp:requests_processing` = currently admitted/in-flight.
const QUEUE_DEPTH = [/requests_deferred/, /queue/i, /waiting/i, /deferred/];
const IN_FLIGHT = [/requests_processing/, /processing/];
// Active-time denominators (llama.cpp "prompt/predict process time" counters):
// throughput = Δtokens / Δseconds, unaffected by idle time inside the poll
// window (a short burst between slow polls would otherwise be diluted).
const PROMPT_SECONDS = [
  /^llamacpp:prompt_seconds_total$/,
  /^prompt_seconds(_total)?$/,
  /^.*prompt_seconds_total$/,
];
const PREDICT_SECONDS = [
  /^llamacpp:tokens_predicted_seconds_total$/,
  /^tokens_predicted_seconds(_total)?$/,
  /^.*tokens_predicted_seconds_total$/,
];
const TTFT_HISTOGRAMS = [
  'gufo_time_to_first_token_seconds',
  'time_to_first_token_seconds',
  'ttft_seconds',
];

// ---------------------------------------------------------------------------
// Derive one snapshot from parsed samples
// ---------------------------------------------------------------------------

function deriveCounters(samples) {
  return {
    promptTokens: sumMatching(samples, PROMPT_TOKENS, PROMPT_EXCLUDE),
    generatedTokens: sumMatching(samples, GENERATED_TOKENS, /_seconds/),
    cachedTokens: sumMatching(samples, CACHED_TOKENS),
    promptSeconds: sumMatching(samples, PROMPT_SECONDS, /cached/),
    predictSeconds: sumMatching(samples, PREDICT_SECONDS),
    decodeSpeedReported: firstGauge(samples, DECODE_SPEED_GAUGE),
    prefillSpeedReported: firstGauge(samples, PREFILL_SPEED_GAUGE),
    queueDepth: firstGauge(samples, QUEUE_DEPTH),
    inFlight: firstGauge(samples, IN_FLIGHT),
    ttftMeanSeconds: histogramMean(samples, TTFT_HISTOGRAMS),
    ttftP50Seconds: histogramQuantile(samples, 'gufo_time_to_first_token_seconds', 0.5),
    ttftP95Seconds: histogramQuantile(samples, 'gufo_time_to_first_token_seconds', 0.95),
    ttftP99Seconds: histogramQuantile(samples, 'gufo_time_to_first_token_seconds', 0.99),
  };
}

// ---------------------------------------------------------------------------
// Endpoint fetching
// ---------------------------------------------------------------------------

async function fetchText(url, timeoutMs) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs || FETCH_TIMEOUT_MS),
    headers: { accept: 'text/plain, application/json, */*' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  return res.text();
}

async function fetchJson(url, timeoutMs) {
  const text = await fetchText(url, timeoutMs);
  try {
    return JSON.parse(text);
  } catch {
    return { unparsed: text.slice(0, 500) };
  }
}

// Summarize llama-server-style /slots output defensively: shape varies by
// gufo version, so only report what is actually present.
function summarizeSlots(data) {
  if (!data) return null;
  const list = Array.isArray(data) ? data : Array.isArray(data.slots) ? data.slots : null;
  if (!list) {
    return { unknownShape: true, preview: JSON.stringify(data).slice(0, 300) };
  }
  let active = 0;
  const slots = list.map((slot, index) => {
    const id = slot.id ?? slot.slot_id ?? index;
    const state = slot.state ?? (slot.is_processing ? 'processing' : 'idle');
    const processing = Boolean(slot.is_processing) || state === 'processing';
    if (processing) active += 1;
    // gufo/llama-server nest per-slot progress under next_token[0].n_decoded.
    const nested =
      Array.isArray(slot.next_token) && slot.next_token[0] ? slot.next_token[0] : null;
    return {
      id,
      state: String(state),
      processing,
      decoded: Number.isFinite(slot.n_decoded)
        ? slot.n_decoded
        : nested && Number.isFinite(nested.n_decoded)
          ? nested.n_decoded
          : null,
    };
  });
  return { total: list.length, active, slots: slots.slice(0, 32) };
}

// ---------------------------------------------------------------------------
// Settings helpers
// ---------------------------------------------------------------------------

// Accept newline-, comma- or semicolon-separated URLs; normalize and dedupe.
function parseTargets(raw) {
  const seen = new Set();
  const targets = [];
  for (const part of String(raw || '').split(/[\n,;]+/)) {
    const url = part.trim().replace(/\/+$/, '');
    if (!url || seen.has(url) || targets.length >= MAX_TARGETS) continue;
    seen.add(url);
    targets.push(url);
  }
  return targets;
}

// ---------------------------------------------------------------------------
// Activation
// ---------------------------------------------------------------------------

exports.activate = async ({ publish, host, log, dataDirectory }) => {
  let stopped = false;
  let timer = null;
  let inFlight = false;
  let lastIngestTs = 0;
  // Per-target rate-delta state, keyed by normalized base URL.
  const previousByTarget = new Map();
  // Per-target EMA smoother state, keyed by normalized base URL.
  const smoothByTarget = new Map();
  // Per-target timestamp of the last observed active slot, for "last active
  // Ns ago" context when everything is idle (traffic is bursty).
  const slotLastActive = new Map();
  // Adaptive polling state: fast-mode flag + consecutive idle poll count.
  let pollFast = false;
  let consecutiveIdle = 0;
  // Per-target last live speed values + timestamp, so idle cards can show
  // "last live X" context instead of a stale gauge forever.
  const lastLiveRates = new Map();
  // Persistent daily-usage state for hub ingest (survives gufo restarts).
  const ingestState = dataDirectory ? loadIngestState(dataDirectory) : { clients: {} };
  let lastStateSave = 0;
  // Rolling window state for TTFT histogram (per-minute delta bins per target).
  const ttftWindows = new Map();
  // Rolling window state for token counts (cache hit / input / output).
  const tokenWindows = new Map();

  // Accumulate per-minute token deltas (new prompt, cached, output).
  function addTokenWindowDelta(base, delta, now) {
    if (!delta || (!delta.p && !delta.c && !delta.o)) return;
    const nowMinute = Math.floor(now / 60000);
    let st = tokenWindows.get(base);
    if (!st) {
      st = { minuteKey: nowMinute, cur: { p: 0, c: 0, o: 0 }, bins: [] };
      tokenWindows.set(base, st);
    }
    if (st.minuteKey !== nowMinute) {
      if (st.cur.p || st.cur.c || st.cur.o) {
        st.bins.push({ minuteKey: st.minuteKey, ...st.cur });
      }
      st.minuteKey = nowMinute;
      st.cur = { p: 0, c: 0, o: 0 };
    }
    st.cur.p += delta.p;
    st.cur.c += delta.c;
    st.cur.o += delta.o;
  }

  // Sum the token window for a target (pruning expired minute bins).
  function tokenWindowStats(base, windowMinutes, now) {
    const st = tokenWindows.get(base);
    if (!st) return { prompt: 0, cached: 0, output: 0 };
    const nowMinute = Math.floor(now / 60000);
    const cutoff = nowMinute - (windowMinutes - 1);
    st.bins = st.bins.filter((b) => b.minuteKey >= cutoff);
    let p = st.cur.p;
    let c = st.cur.c;
    let o = st.cur.o;
    for (const b of st.bins) {
      p += b.p;
      c += b.c;
      o += b.o;
    }
    return { prompt: p, cached: c, output: o };
  }

  // Update the per-target TTFT window with the latest cumulative histogram and
  // return windowed {mean, p50, p95, p99}. windowMinutes <= 0 returns the
  // lifetime cumulative values. Accumulation starts when the plugin first
  // observes the target (or after a gufo restart); earlier history is not
  // reconstructable.
  function updateTtftWindow(base, hist, now, windowMinutes) {
    if (!hist) return null;
    const nowMinute = Math.floor(now / 60000);
    let st = ttftWindows.get(base);
    if (
      !st ||
      st.les.length !== hist.les.length ||
      st.les.some((l, i) => l !== hist.les[i])
    ) {
      st = {
        les: hist.les,
        prevBuckets: hist.buckets.slice(),
        prevSum: hist.sum,
        prevCount: hist.count,
        minuteKey: nowMinute,
        cur: { buckets: hist.les.map(() => 0), sum: 0, count: 0 },
        bins: [],
      };
      ttftWindows.set(base, st);
    } else {
      const reset =
        hist.count < st.prevCount ||
        hist.sum < st.prevSum ||
        hist.buckets.some((v, i) => v < st.prevBuckets[i]);
      if (reset) {
        // gufo restart: counters went backwards; start a fresh window.
        st.prevBuckets = hist.buckets.slice();
        st.prevSum = hist.sum;
        st.prevCount = hist.count;
        st.minuteKey = nowMinute;
        st.cur = { buckets: hist.les.map(() => 0), sum: 0, count: 0 };
        st.bins = [];
      } else {
        if (st.minuteKey !== nowMinute) {
          if (st.cur.count > 0 || st.cur.buckets.some((v) => v > 0)) {
            st.bins.push({ minuteKey: st.minuteKey, ...st.cur });
          }
          st.minuteKey = nowMinute;
          st.cur = { buckets: hist.les.map(() => 0), sum: 0, count: 0 };
        }
        for (let i = 0; i < hist.buckets.length; i++) {
          st.cur.buckets[i] += hist.buckets[i] - st.prevBuckets[i];
        }
        st.cur.sum += hist.sum - st.prevSum;
        st.cur.count += hist.count - st.prevCount;
        st.prevBuckets = hist.buckets.slice();
        st.prevSum = hist.sum;
        st.prevCount = hist.count;
      }
    }
    if (windowMinutes <= 0) {
      const v = ttftValuesFromCumulative(hist.les, hist.buckets, hist.sum, hist.count);
      return { ...v, windowMinutes: 0 };
    }
    const cutoff = nowMinute - (windowMinutes - 1);
    st.bins = st.bins.filter((b) => b.minuteKey >= cutoff);
    const cum = hist.les.map(() => 0);
    let sum = 0;
    let count = 0;
    const add = (b) => {
      for (let i = 0; i < cum.length; i++) cum[i] += b.buckets[i];
      sum += b.sum;
      count += b.count;
    };
    for (const b of st.bins) add(b);
    add(st.cur);
    // Note: the summed bucket deltas already form a cumulative distribution
    // (delta of a cumulative counter is itself cumulative across the window);
    // do NOT running-sum again.
    const v = ttftValuesFromCumulative(hist.les, cum, sum, count);
    return { ...v, windowMinutes };
  }

  async function readSettings() {
    try {
      const snapshot = await host.call('settings.get');
      return { ...DEFAULTS, ...(snapshot && snapshot.values ? snapshot.values : {}) };
    } catch (error) {
      if (log) log(`settings.get failed, using defaults: ${error && error.message}`);
      return { ...DEFAULTS };
    }
  }

  function derivedRates(now, base, counters) {
    const rates = {
      decodeTokPerSecond: null,
      prefillTokPerSecond: null,
      windowSeconds: null,
      decodeBasis: null,
      prefillBasis: null,
    };
    const previous = previousByTarget.get(base);
    if (!previous || !counters) return rates;
    const dt = (now - previous.ts) / 1000;
    if (dt <= 0.5) return rates;
    rates.windowSeconds = Math.round(dt * 10) / 10;
    // Throughput = Δtokens / Δactive-seconds when the engine exposes process
    // time counters; otherwise fall back to Δtokens / wall-time. Active-time
    // avoids diluting short bursts that fall inside an idle poll window.
    const compute = (nowTokens, prevTokens, nowSeconds, prevSeconds) => {
      if (
        !Number.isFinite(nowTokens) ||
        !Number.isFinite(prevTokens) ||
        nowTokens < prevTokens
      ) {
        return { rate: null, basis: null };
      }
      const dTokens = nowTokens - prevTokens;
      const dSeconds =
        Number.isFinite(nowSeconds) && Number.isFinite(prevSeconds)
          ? nowSeconds - prevSeconds
          : null;
      if (dSeconds !== null && dSeconds > 0.0005) {
        return { rate: dTokens / dSeconds, basis: 'active-time' };
      }
      return { rate: dTokens / dt, basis: 'wall-time' };
    };
    const decode = compute(
      counters.generatedTokens,
      previous.generatedTokens,
      counters.predictSeconds,
      previous.predictSeconds,
    );
    if (decode.rate !== null) {
      rates.decodeTokPerSecond = Math.round(decode.rate * 10) / 10;
      rates.decodeBasis = decode.basis;
    }
    const prefill = compute(
      counters.promptTokens,
      previous.promptTokens,
      counters.promptSeconds,
      previous.promptSeconds,
    );
    if (prefill.rate !== null) {
      rates.prefillTokPerSecond = Math.round(prefill.rate * 10) / 10;
      rates.prefillBasis = prefill.basis;
    }
    return rates;
  }

  async function pollTarget(base, fetchTimeout, ttftWindowMinutes) {
    const payload = {
      base,
      ok: false,
      error: null,
      counters: null,
      rates: { decodeTokPerSecond: null, prefillTokPerSecond: null, windowSeconds: null },
      queueDepth: null,
      inFlight: null,
      ttftMeanSeconds: null,
      ttftP50Seconds: null,
      ttftP95Seconds: null,
      ttftP99Seconds: null,
      ttftWindowMinutes: ttftWindowMinutes ?? null,
      ttftWindowSamples: null,
      slots: null,
      slotsError: null,
      props: null,
      modelName: null,
      metricNames: [],
      samples: [],
    };

    try {
      const text = await fetchText(`${base}/metrics`, fetchTimeout);
      const samples = parsePrometheus(text);
      payload.metricNames = [...new Set(samples.map((s) => s.name))].slice(0, 200);
      payload.samples = samples.slice(0, MAX_SAMPLES_PUBLISHED).map((s) => s.raw);
      const counters = deriveCounters(samples);
      payload.counters = counters;
      payload.queueDepth = counters.queueDepth;
      payload.inFlight = counters.inFlight;
      payload.ttftMeanSeconds = counters.ttftMeanSeconds;
      payload.ttftP50Seconds = counters.ttftP50Seconds;
      payload.ttftP95Seconds = counters.ttftP95Seconds;
      payload.ttftP99Seconds = counters.ttftP99Seconds;
      payload.ok = true;
      const now = Date.now();
      // TTFT card shows rolling-window values (lifetime when window = 0).
      const ttftWindow = updateTtftWindow(
        base,
        extractTtftHistogram(samples),
        now,
        ttftWindowMinutes ?? DEFAULTS.ttftWindowMinutes,
      );
      if (ttftWindow) {
        payload.ttftMeanSeconds = ttftWindow.mean;
        payload.ttftP50Seconds = ttftWindow.p50;
        payload.ttftP95Seconds = ttftWindow.p95;
        payload.ttftP99Seconds = ttftWindow.p99;
        payload.ttftWindowSamples = ttftWindow.count;
        payload.ttftWindowMinutes = ttftWindow.windowMinutes;
      }
      payload.rates = derivedRates(now, base, counters);
      const prev = previousByTarget.get(base);
      payload._prev = prev
        ? {
            promptTokens: prev.promptTokens,
            generatedTokens: prev.generatedTokens,
            cachedTokens: prev.cachedTokens,
          }
        : null;
      previousByTarget.set(base, {
        ts: now,
        promptTokens: counters.promptTokens,
        generatedTokens: counters.generatedTokens,
        cachedTokens: counters.cachedTokens,
        promptSeconds: counters.promptSeconds,
        predictSeconds: counters.predictSeconds,
      });
    } catch (error) {
      payload.error = String((error && error.message) || error);
      previousByTarget.delete(base); // rates need two consecutive good polls
    }

    // Best-effort companions; failures here do not mark the target failed.
    try {
      payload.slots = summarizeSlots(await fetchJson(`${base}/slots`, fetchTimeout));
    } catch (error) {
      payload.slotsError = String((error && error.message) || error);
    }
    try {
      const props = await fetchJson(`${base}/props`, fetchTimeout);
      if (props && !props.unparsed) {
        payload.props = {
          model: props.model_path ?? props.model ?? null,
          build: props.build_commit ?? props.version ?? props.commit ?? null,
          context: props.n_ctx ?? props.context_length ?? null,
          raw: JSON.stringify(props).slice(0, 400),
        };
      }
    } catch {
      // /props optional
    }
    // Preferred display label: the served model name from the OpenAI API,
    // e.g. `gufo-35b` (set via --served-model-name). Falls back to /props.
    try {
      const models = await fetchJson(`${base}/v1/models`, fetchTimeout);
      const first = models && Array.isArray(models.data) && models.data[0];
      if (first && typeof first.id === 'string' && first.id) payload.modelName = first.id;
    } catch {
      // /v1/models optional
    }

    return payload;
  }

  async function tick() {
    if (stopped || inFlight) return;
    inFlight = true;
    const settings = await readSettings();
    const targets = parseTargets(settings.gufoUrls);
    // Adaptive polling: idlePollSec between idle polls; any detected activity
    // switches to 1s fast polling; >5 consecutive idle polls in fast mode
    // return to the idle interval. idlePollSec = 0 disables adaptivity
    // (always 1s).
    const idlePollSec = Math.min(
      60,
      Math.max(0, Math.round(Number(settings.idlePollSec ?? DEFAULTS.idlePollSec))),
    );
    // Scale the fetch timeout with the poll interval so a slow endpoint
    // cannot freeze fast polling for multiple seconds.
    const fetchTimeout = Math.max(1500, Math.min(8000, (idlePollSec || 1) * 2000));
    // TTFT rolling window (minutes; 0 = lifetime cumulative).
    const ttftWindowMinutes = Math.min(
      1440,
      Math.max(0, Math.round(Number(settings.ttftWindowMinutes ?? DEFAULTS.ttftWindowMinutes))),
    );
    // Cache-hit rolling window (minutes; 0 = lifetime cumulative).
    const cacheWindowMinutes = Math.min(
      1440,
      Math.max(0, Math.round(Number(settings.cacheWindowMinutes ?? DEFAULTS.cacheWindowMinutes))),
    );

    // Drop rate state for targets that were removed from settings.
    for (const base of [...previousByTarget.keys()]) {
      if (!targets.includes(base)) previousByTarget.delete(base);
    }

    const payload = {
      ts: Date.now(),
      pollMode: 'idle',
      nextPollMs: 0,
      targets: [],
    };

    // Poll targets concurrently but keep the overall tick bounded.
    const results = await Promise.allSettled(
      targets.map((base) => pollTarget(base, fetchTimeout, ttftWindowMinutes)),
    );
    payload.targets = results.map((r, i) =>
      r.status === 'fulfilled'
        ? r.value
        : {
            base: targets[i],
            ok: false,
            error: String((r.reason && r.reason.message) || r.reason),
            counters: null,
            rates: { decodeTokPerSecond: null, prefillTokPerSecond: null, windowSeconds: null },
            queueDepth: null,
            inFlight: null,
            ttftMeanSeconds: null,
            ttftP50Seconds: null,
            ttftP95Seconds: null,
            ttftP99Seconds: null,
            ttftWindowMinutes,
            slots: null,
            slotsError: null,
            props: null,
            modelName: null,
            metricNames: [],
            samples: [],
          },
    );

    // Fold per-target counter deltas into the persistent daily state and
    // (when enabled) publish a synthetic device record to the hub.
    const dayKey = dayKeyOf(new Date());
    let stateDirty = false;
    // Any counter movement or in-flight/slot activity counts as "active" for
    // the polling state machine — broader than the display gate so that no
    // burst can slip between slow idle polls.
    let anyActivity = false;
    for (const target of payload.targets) {
      if (
        target.ok &&
        ((target.inFlight || 0) > 0 || (target.slots && target.slots.active > 0))
      ) {
        anyActivity = true;
      }
      const prev = target._prev;
      delete target._prev;
      if (!target.ok || !target.counters || !prev) continue;
      const cur = target.counters;
      // A counter smaller than the stored one means gufo restarted: count the
      // fresh value as new usage (the pre-restart part is already accumulated).
      const step = (nowVal, prevVal) =>
        Number.isFinite(nowVal) && Number.isFinite(prevVal)
          ? nowVal >= prevVal
            ? nowVal - prevVal
            : nowVal
          : 0;
      const dPrompt = step(cur.promptTokens, prev.promptTokens);
      const dCached = step(cur.cachedTokens, prev.cachedTokens);
      const dOutput = step(cur.generatedTokens, prev.generatedTokens);
      if (dPrompt || dCached || dOutput) {
        anyActivity = true;
        // A counter movement proves a request ran even if the /slots sample
        // missed the brief in-flight window — keep "last active" honest.
        slotLastActive.set(target.base, payload.ts);
        applyIngestDelta(
          ingestState,
          target.modelName || target.base,
          { t: dPrompt + dCached, c: dCached, o: dOutput },
          dayKey,
        );
        stateDirty = true;
      }
      // Remember per-window token deltas for the display gate below.
      target._burst = { decode: dOutput, prefill: dPrompt };
      // Feed the cache-hit rolling window (per-minute bins).
      addTokenWindowDelta(target.base, { p: dPrompt, c: dCached, o: dOutput }, payload.ts);
    }

    // Compute the cache-hit window stats for each target (lifetime when
    // cacheWindowMinutes = 0).
    for (const target of payload.targets) {
      target.cacheWindowMinutes = cacheWindowMinutes;
      const c = target.counters || null;
      if (cacheWindowMinutes > 0) {
        const w = tokenWindowStats(target.base, cacheWindowMinutes, payload.ts);
        target.cacheWindow = { windowMinutes: cacheWindowMinutes, ...w };
      } else if (c) {
        target.cacheWindow = {
          windowMinutes: 0,
          prompt: c.promptTokens,
          cached: c.cachedTokens,
          output: c.generatedTokens,
        };
      } else {
        target.cacheWindow = null;
      }
    }
    // Debounce state writes: at 1s polling, writing every tick is waste.
    if (stateDirty && dataDirectory && Date.now() - lastStateSave >= 5000) {
      saveIngestState(dataDirectory, ingestState);
      lastStateSave = Date.now();
    }

    // EMA smoothing pass over derived rates to reduce visual jitter.
    // alpha = 1 - exp(-dt/tau); samples above the physical clamp are
    // artifacts and never seed or move the smoother.
    const tau = Math.max(0, Number(settings.smoothingTauSec) || 0);
    payload.smoothingTauSec = tau;
    const clamps = {
      decodeTokPerSecond: DECODE_PLAUSIBLE_MAX,
      prefillTokPerSecond: PREFILL_PLAUSIBLE_MAX,
    };
    for (const target of payload.targets) {
      const r = target.rates;
      if (!r) continue;
      const sm = smoothByTarget.get(target.base) || {};
      const dt = sm.lastTs ? (payload.ts - sm.lastTs) / 1000 : 0;
      const alpha = tau > 0 && dt > 0 ? 1 - Math.exp(-dt / tau) : 1;
      for (const key of Object.keys(clamps)) {
        const raw = r[key];
        const prev = sm[key];
        const burst = target._burst || {};
        const burstTokens = key === 'decodeTokPerSecond' ? burst.decode : burst.prefill;
        // Tiny bursts (keepalive pings) are noise for display: treat as idle
        // even though active-time math would give them a high instantaneous
        // rate.
        const meaningful =
          !Number.isFinite(burstTokens) || burstTokens >= MIN_BURST_TOKENS;
        if (Number.isFinite(raw) && raw > 0 && meaningful) {
          const clamped = Math.min(raw, clamps[key]);
          // Fast attack: when the smoother is at/near zero (idle), jump to the
          // measured rate immediately instead of climbing for several seconds.
          const next =
            prev === undefined || !Number.isFinite(prev) || alpha >= 1 || prev <= 0.5
              ? clamped
              : prev + alpha * (clamped - prev);
          sm[key] = next;
          r[`${key}Smoothed`] = Math.round(next * 10) / 10;
        } else if (Number.isFinite(prev)) {
          // Idle sample: decay the smoother toward zero instead of freezing.
          const next = alpha >= 1 ? 0 : prev * (1 - alpha);
          sm[key] = next;
          r[`${key}Smoothed`] = Math.round(next * 10) / 10;
        } else {
          // No previous smoothed value: seed with 0 when the raw rate was
          // suppressed as a tiny burst, otherwise mirror the raw value.
          r[`${key}Smoothed`] =
            Number.isFinite(raw) && !(raw > 0 && !meaningful)
              ? Math.round(raw * 10) / 10
              : Number.isFinite(raw)
                ? 0
                : null;
        }
      }
      sm.lastTs = payload.ts;
      smoothByTarget.set(target.base, sm);
      delete target._burst;
    }

    // Track last-active-slot timestamps so the UI can tell "idle now" from
    // "idle for a while" (traffic is bursty; 0/4 alone is ambiguous).
    // Also remember the last live speeds so idle cards can report context.
    for (const target of payload.targets) {
      if (target.ok && target.slots && target.slots.active > 0) {
        slotLastActive.set(target.base, payload.ts);
      }
      target.slotsLastActiveAgo = slotLastActive.has(target.base)
        ? Math.round((payload.ts - slotLastActive.get(target.base)) / 1000)
        : null;
      const r = target.rates || {};
      const liveD = Number.isFinite(r.decodeTokPerSecondSmoothed)
        ? r.decodeTokPerSecondSmoothed
        : r.decodeTokPerSecond;
      const liveP = Number.isFinite(r.prefillTokPerSecondSmoothed)
        ? r.prefillTokPerSecondSmoothed
        : r.prefillTokPerSecond;
      if (
        target.ok &&
        ((liveD || 0) >= MIN_LIVE_ACTIVITY || (liveP || 0) >= MIN_LIVE_ACTIVITY)
      ) {
        lastLiveRates.set(target.base, {
          ts: payload.ts,
          decode: Number.isFinite(liveD) ? liveD : null,
          prefill: Number.isFinite(liveP) ? liveP : null,
        });
      }
      const live = lastLiveRates.get(target.base);
      target.lastActivityAgo = live ? Math.round((payload.ts - live.ts) / 1000) : null;
      target.lastLive = live ? { decode: live.decode, prefill: live.prefill } : null;
    }

    payload.ingest = null;
    if (
      settings.ingestEnabled &&
      settings.hubUrl &&
      Date.now() - lastIngestTs >= (Number(settings.ingestIntervalSec) || 60) * 1000
    ) {
      try {
        const record = buildIngestRecord(ingestState, settings);
        const hub = String(settings.hubUrl).replace(/\/+$/, '');
        const res = await fetch(`${hub}/api/ingest`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${settings.hubSecret || ''}`,
          },
          body: JSON.stringify(record),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        lastIngestTs = Date.now();
        payload.ingest = { ok: true, at: new Date().toISOString(), clients: record.trackedClients };
      } catch (error) {
        payload.ingest = { ok: false, error: String((error && error.message) || error) };
      }
    }

    // Adaptive polling state machine:
    //   idlePollSec <= 0               -> always 1s (adaptivity disabled)
    //   activity detected              -> fast mode (1s)
    //   fast mode idle longer than the idle interval -> back to idle interval
    //     (hysteresis is TIME-based: fast mode keeps 1s polling for
    //      ~idlePollSec seconds after activity stops, to catch follow-up
    //      bursts, then steps down)
    //   otherwise                      -> keep current mode's interval
    let nextDelayMs;
    if (idlePollSec <= 0) {
      pollFast = false;
      consecutiveIdle = 0;
      nextDelayMs = 1000;
    } else if (anyActivity) {
      pollFast = true;
      consecutiveIdle = 0;
      nextDelayMs = 1000;
    } else {
      consecutiveIdle += 1;
      if (pollFast && consecutiveIdle > Math.max(1, idlePollSec)) {
        pollFast = false;
        consecutiveIdle = 0;
      }
      nextDelayMs = (pollFast ? 1 : idlePollSec) * 1000;
    }
    payload.pollMode = pollFast ? 'fast' : 'idle';
    payload.nextPollMs = nextDelayMs;

    try {
      publish(payload);
    } catch (error) {
      if (log) log(`publish failed: ${error && error.message}`);
    }

    inFlight = false;
    if (!stopped) timer = setTimeout(tick, nextDelayMs);
  }

  // Kick off the first poll immediately.
  void tick();

  return {
    async call(method, value) {
      if (method === 'refresh') {
        await tick();
        return true;
      }
      throw new Error(`Unknown operation: ${method}`);
    },
    update() {
      // The host starts this backend on visible demand and stops it when the
      // last demand disappears; nothing extra to do per update.
    },
    dispose() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
      // Flush any debounced state so nothing is lost on disable/reload.
      if (dataDirectory) saveIngestState(dataDirectory, ingestState);
      previousByTarget.clear();
      smoothByTarget.clear();
      slotLastActive.clear();
      lastLiveRates.clear();
    },
  };
};