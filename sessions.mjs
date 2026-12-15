// Session diagnosis for the ST API panel.
// Folds DSH session events into one record per model request, finds the places worth a look
// (cache drops, retries, failures, slow requests, near-full context), and matches requests to
// relay log rows. Message text never leaves this module: only titles, numbers and event kinds do.

const CACHE_MIN_PROMPT = 8000;
const CACHE_GOOD = 0.5;
const CACHE_LOW = 0.2;
const IDLE_CACHE_MS = 5 * 60_000;
const SLOW_MIN_MS = 90_000;
const SLOW_FACTOR = 3;
const CONTEXT_WARN = 0.8;
const LIST_LIMIT_MAX = 100;
const CACHE_ENTRIES = 120;
const RELAY_PAGES = 15;
const MATCH_BEFORE_MS = 5_000;
const MATCH_AFTER_MS = 60_000;

const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const int = (value) => (Number.isInteger(value) ? value : null);
// Relay JSON may encode numbers as strings. Missing values and non-numeric objects must
// stay unknown, never turn into zero through Number(null), Number('') or Number(false).
function relayNumber(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && Math.abs(parsed) <= Number.MAX_SAFE_INTEGER ? parsed : null;
}
const short = (value, max = 160) => {
  const s = text(value);
  return s === null ? null : s.length > max ? s.slice(0, max) + '…' : s;
};

function median(values) {
  const sorted = values.filter((v) => num(v) !== null).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
function minutes(ms) {
  const m = ms / 60_000;
  return m >= 10 ? Math.round(m) + ' 分钟' : (Math.round(m * 10) / 10) + ' 分钟';
}
function seconds(ms) {
  const s = ms / 1000;
  return (s >= 10 ? Math.round(s) : Math.round(s * 10) / 10) + ' 秒';
}
function tokens(n) {
  if (n >= 1e6) return (Math.round(n / 1e5) / 10) + 'M';
  if (n >= 1e4) return Math.round(n / 1000) + 'k';
  if (n >= 1e3) return (Math.round(n / 100) / 10) + 'k';
  return String(n);
}
function percent(rate) {
  return Math.round(rate * 100) + '%';
}

/** Fold one session's events. `inherited` events are a forked prefix: they set context but are not counted. */
export function foldSessionEvents(events, inherited = 0) {
  const steps = new Map();
  const turns = new Map();
  const markers = [];
  let title = null;
  let contextWindow = null;
  let configModel = null;
  let firstTime = null;
  let lastTime = null;
  const list = Array.isArray(events) ? events : [];
  const keyOf = (data) => (int(data?.turn) !== null && int(data?.step) !== null ? data.turn + ':' + data.step : null);
  const stepOf = (data, time) => {
    const key = keyOf(data);
    if (key === null) return null;
    let step = steps.get(key);
    if (!step) {
      step = { turn: data.turn, step: data.step, start: time, end: null, provider: configModel?.provider ?? null, model: configModel?.model ?? null, usage: null, retries: 0, retryCodes: [], attempts: 0, stop: null };
      steps.set(key, step);
    }
    return step;
  };
  for (let index = 0; index < list.length; index += 1) {
    const event = list[index];
    if (!event || typeof event !== 'object') continue;
    const data = event.data && typeof event.data === 'object' ? event.data : {};
    const time = num(event.time);
    const counted = index >= inherited;
    if (event.type === 'session/title') {
      if (text(data.title)) title = data.title.trim();
      continue;
    }
    if (event.type === 'request/header') {
      const config = data.header?.config;
      if (text(config?.model)) configModel = { provider: text(config.provider) ?? 'unknown', model: config.model };
      continue;
    }
    if (event.type === 'request/context') {
      if (num(data.contextWindow) !== null && data.contextWindow > 0) contextWindow = data.contextWindow;
      continue;
    }
    if (!counted) continue;
    if (time !== null) {
      if (firstTime === null || time < firstTime) firstTime = time;
      if (lastTime === null || time > lastTime) lastTime = time;
    }
    switch (event.type) {
      case 'turn/start':
        if (int(data.turn) !== null) turns.set(data.turn, { turn: data.turn, start: time, end: null, status: 'running' });
        break;
      case 'turn/end': {
        if (int(data.turn) === null) break;
        const turn = turns.get(data.turn) ?? { turn: data.turn, start: null };
        const kind = text(data.reason?.kind) ?? 'unknown';
        turn.end = time;
        turn.status = kind;
        turns.set(data.turn, turn);
        if (kind !== 'completed') {
          markers.push({ kind: kind === 'aborted' ? 'aborted' : 'error', time, turn: data.turn, code: short(data.reason?.error?.code, 60) ?? (kind === 'aborted' ? short(data.reason?.reason?.kind, 40) : kind), message: short(data.reason?.error?.message) });
        }
        break;
      }
      case 'step/start':
        stepOf(data, time);
        break;
      case 'assistant/attempt': {
        const step = stepOf(data, time);
        if (step) step.attempts += 1;
        break;
      }
      case 'assistant/message': {
        const step = stepOf(data, time);
        if (!step) break;
        step.end = time;
        const source = data.message?.source;
        if (text(source?.model)) {
          step.provider = text(source.provider) ?? step.provider;
          step.model = source.model;
        }
        const usage = data.usage;
        if (usage && typeof usage === 'object') {
          step.usage = {
            input: num(usage.inputTokens) ?? 0,
            output: num(usage.outputTokens) ?? 0,
            cacheRead: num(usage.cacheReadTokens) ?? 0,
            cacheWrite: num(usage.cacheWriteTokens) ?? 0,
          };
        }
        step.stop = text(source?.replayState?.response?.stopReason) ?? step.stop;
        break;
      }
      case 'llm/retry': {
        const step = stepOf(data, time);
        if (step) {
          step.retries += 1;
          const code = short(data.failure?.code, 40) ?? 'UNKNOWN';
          if (!step.retryCodes.includes(code)) step.retryCodes.push(code);
        }
        markers.push({ kind: 'retry', time, turn: int(data.turn), step: int(data.step), code: short(data.failure?.code, 40) });
        break;
      }
      case 'compaction/start':
        markers.push({ kind: 'compaction', time, turn: int(data.turn) });
        break;
      case 'compaction/end':
        if (data.error) markers.push({ kind: 'compaction-failed', time, turn: int(data.turn), message: short(String(data.error)) });
        break;
      case 'compaction/prune':
        markers.push({ kind: 'prune', time, tokens: num(data.shadowedTokenCount) });
        break;
      default:
        break;
    }
  }
  return { title, contextWindow, firstTime, lastTime, steps: [...steps.values()], turns: [...turns.values()], markers };
}

/** Turn a fold into ordered requests, markers placed on requests, anomalies and a summary. */
export function analyzeSession(fold) {
  const ordered = fold.steps
    .slice()
    .sort((a, b) => (a.start ?? a.end ?? 0) - (b.start ?? b.end ?? 0) || a.turn - b.turn || a.step - b.step);
  const steps = [];
  let previous = null;
  for (const raw of ordered) {
    const usage = raw.usage;
    const prompt = usage ? usage.input + usage.cacheRead + usage.cacheWrite : null;
    const start = raw.start ?? raw.end;
    const step = {
      index: steps.length,
      turn: raw.turn,
      step: raw.step,
      start,
      end: raw.end,
      provider: raw.provider,
      model: raw.model,
      input: usage ? usage.input : null,
      output: usage ? usage.output : null,
      cacheRead: usage ? usage.cacheRead : null,
      cacheWrite: usage ? usage.cacheWrite : null,
      prompt,
      cacheRate: prompt ? usage.cacheRead / prompt : null,
      durationMs: raw.end !== null && start !== null ? Math.max(0, raw.end - start) : null,
      idleBeforeMs: previous && previous.end !== null && start !== null ? Math.max(0, start - previous.end) : null,
      retries: raw.retries,
      retryCodes: raw.retryCodes,
      stop: raw.stop,
      complete: Boolean(usage),
    };
    steps.push(step);
    previous = step;
  }
  const stepAt = (time) => {
    if (time === null || !steps.length) return null;
    const found = steps.find((step) => step.start !== null && step.start >= time);
    return found ? found.index : steps.length - 1;
  };
  const markers = fold.markers.map((marker) => {
    let stepIndex = null;
    if (marker.turn !== null && marker.turn !== undefined && marker.step !== null && marker.step !== undefined) {
      const hit = steps.find((s) => s.turn === marker.turn && s.step === marker.step);
      if (hit) stepIndex = hit.index;
    }
    if (stepIndex === null && (marker.kind === 'error' || marker.kind === 'aborted') && marker.turn !== null) {
      const inTurn = steps.filter((s) => s.turn === marker.turn);
      if (inTurn.length) stepIndex = inTurn[inTurn.length - 1].index;
    }
    if (stepIndex === null) stepIndex = stepAt(marker.time);
    return { ...marker, stepIndex };
  });
  for (let i = 1; i < steps.length; i += 1) {
    const before = steps[i - 1];
    const now = steps[i];
    if (now.model && before.model && (now.model !== before.model || now.provider !== before.provider)) {
      markers.push({ kind: 'model', time: now.start, stepIndex: i, from: before.model, to: now.model });
    }
  }
  markers.sort((a, b) => (a.stepIndex ?? 0) - (b.stepIndex ?? 0) || (a.time ?? 0) - (b.time ?? 0));

  const anomalies = [];
  const requests = steps.filter((s) => s.complete);
  const between = (from, to, kinds) => markers.filter((m) => kinds.includes(m.kind) && m.time !== null && from !== null && to !== null && m.time >= from && m.time <= to);
  const errorSteps = new Set(markers.filter((m) => m.kind === 'error').map((m) => m.stepIndex));

  // Cache: a comparable request after a well-cached one suddenly reads little from cache.
  // Drops with a visible cause are expected and shown as hints. Unexplained one-off drops that
  // recover on the next request are summed into one entry; sustained ones are listed alone.
  const blips = [];
  for (let i = 1; i < requests.length; i += 1) {
    const step = requests[i];
    const reference = requests[i - 1];
    if (step.prompt < CACHE_MIN_PROMPT || reference.prompt < CACHE_MIN_PROMPT) continue;
    if (!(reference.cacheRate >= CACHE_GOOD && step.cacheRate < CACHE_LOW)) continue;
    let lowRun = 0;
    for (let j = i + 1; j < requests.length && requests[j].provider === step.provider && requests[j].model === step.model && requests[j].prompt >= CACHE_MIN_PROMPT && requests[j].cacheRate < CACHE_GOOD; j += 1) lowRun += 1;
    const missed = Math.max(0, Math.round(step.prompt * (reference.cacheRate - step.cacheRate)));
    const switched = reference.model !== step.model || reference.provider !== step.provider;
    const context = between(reference.end ?? reference.start, step.start, ['compaction', 'prune']);
    const idle = step.idleBeforeMs !== null && step.idleBeforeMs >= IDLE_CACHE_MS;
    const reasons = [];
    if (switched) reasons.push('上一请求用的是 ' + reference.model + '，换模型后缓存无法沿用');
    if (context.some((m) => m.kind === 'compaction')) reasons.push('两次请求之间发生了上下文压缩，提示前缀已改变');
    else if (context.some((m) => m.kind === 'prune')) reasons.push('两次请求之间裁剪了旧的工具结果，提示前缀可能改变');
    if (idle) reasons.push('距上一请求空闲了 ' + minutes(step.idleBeforeMs) + '，提示缓存通常在空闲约 5 分钟后过期');
    const explained = reasons.length > 0;
    if (!explained && lowRun === 0) {
      blips.push({ step, missed, from: reference.cacheRate });
      continue;
    }
    anomalies.push({
      kind: 'cache',
      severity: explained ? 'low' : missed >= 20000 ? 'high' : 'medium',
      stepIndex: step.index,
      steps: requests.slice(i, i + lowRun + 1).map((s) => s.index),
      title: explained ? '缓存重建（原因明确）' : '缓存利用持续偏低',
      facts: '请求 #' + (step.index + 1) + ' 的缓存利用从 ' + percent(reference.cacheRate) + ' 降到 ' + percent(step.cacheRate) + '：输入 ' + tokens(step.prompt) + ' tokens 中只有 ' + tokens(step.cacheRead) + ' 来自缓存；相较上一请求的缓存利用率，估算约 ' + tokens(missed) + ' tokens 未能复用缓存（估算，不代表额外费用）。' + (lowRun ? '之后又连续 ' + lowRun + ' 次请求保持偏低。' : '后续暂无同模型的持续低缓存记录。'),
      cause: explained ? reasons.join('；') + '。这属于预期行为。' : '同一模型、没有压缩，也没有长时间空闲，缓存却连续多次没有生效。可能是提示前缀在每次请求间都有变化，或者中转站把请求分到了不同的上游节点；仅凭本地记录无法确认。',
      inferred: !explained,
      missedTokens: missed,
    });
  }
  if (blips.length) {
    const missed = blips.reduce((n, b) => n + b.missed, 0);
    const share = requests.length ? blips.length / requests.length : 0;
    anomalies.push({
      kind: 'cache',
      severity: missed >= 200000 || blips.length >= 5 ? 'medium' : 'low',
      stepIndex: blips[0].step.index,
      steps: blips.map((b) => b.step.index),
      occurrences: blips.map((b) => ({ stepIndex: b.step.index, missedTokens: b.missed })),
      title: '偶发缓存未命中 ' + blips.length + ' 次',
      facts: blips.length + ' 次请求的缓存利用突然降到 20% 以下，下一次又恢复正常，占全部请求的 ' + percent(share) + '；相较各自上一请求的缓存利用率，估算合计约 ' + tokens(missed) + ' tokens 未能复用缓存（估算，不代表额外费用）。涉及请求 ' + blips.slice(0, 8).map((b) => '#' + (b.step.index + 1)).join('、') + (blips.length > 8 ? ' 等' : '') + '。',
      cause: '这些请求前后没有换模型、压缩或长时间空闲。单次未命中后立即恢复，更像是中转站或上游的缓存节点没有命中，而不是会话内容的问题；仅凭本地记录无法确认。',
      inferred: true,
      missedTokens: missed,
    });
  }

  // Retries: the request eventually returned, but the user waited and may have paid for failed attempts.
  // A retry that ended without a reply is reported once, by the turn error below.
  for (const step of steps) {
    if (!step.retries || (!step.complete && errorSteps.has(step.index))) continue;
    const codes = step.retryCodes;
    anomalies.push({
      kind: 'retry',
      severity: step.retries >= 3 || !step.complete ? 'high' : 'medium',
      stepIndex: step.index,
      steps: [step.index],
      title: '请求 #' + (step.index + 1) + ' 重试了 ' + step.retries + ' 次',
      facts: '失败原因：' + codes.join('、') + '。' + (step.complete ? '最终成功' + (step.durationMs !== null ? '，从开始到返回共 ' + seconds(step.durationMs) : '') + '。' : '最终没有得到回复。'),
      cause: codes.includes('RATE_LIMIT') ? '上游返回限流，常见于中转站该分组繁忙或并发受限。'
        : codes.some((c) => /TIMEOUT|TRANSPORT/.test(c)) ? '连接中断或超时，问题出在网络、中转站或上游，与会话内容无关。'
        : '上游返回了错误，DSH 自动重试。',
      inferred: false,
    });
  }

  // Turn failures. A user abort is informational, not a fault.
  for (const marker of markers) {
    if (marker.kind !== 'error' && marker.kind !== 'compaction-failed') continue;
    const detail = (marker.code ?? '') + ' ' + (marker.message ?? '');
    const quota = /insufficient[ _]user[ _]quota|余额不足|quota.*(?:not enough|insufficient)/i.test(detail);
    anomalies.push({
      kind: 'error',
      severity: 'high',
      stepIndex: marker.stepIndex,
      steps: marker.stepIndex === null ? [] : [marker.stepIndex],
      title: quota ? '中转站余额不足，请求被拒绝' : marker.kind === 'compaction-failed' ? '上下文压缩失败' : '第 ' + marker.turn + ' 轮以错误结束',
      facts: [marker.code, marker.message].filter(Boolean).join('：') || '会话记录没有给出错误详情。',
      cause: quota ? '账户余额已用完或不足以支付这次请求。充值后重新发送即可。'
        : marker.code === 'max-tokens' ? '输出达到长度上限被截断。'
        : /refused/i.test(detail) ? '模型拒绝完成这次请求，通常来自上游的内容策略。'
        : /timeout|524|504|502/i.test(detail) ? '中转站或上游超时，没有返回完整响应。'
        : '请求在 DSH 或上游失败，本轮回复可能不完整。',
      inferred: false,
      quota,
    });
  }

  // Slow: well beyond this model's own median while producing little output. Long output explains itself.
  const medians = new Map();
  for (const step of requests) {
    const key = step.provider + '/' + step.model;
    if (!medians.has(key)) medians.set(key, median(requests.filter((s) => s.provider + '/' + s.model === key).map((s) => s.durationMs)));
  }
  for (const step of requests) {
    const typical = medians.get(step.provider + '/' + step.model);
    if (step.durationMs === null || typical === null || typical <= 0 || step.retries) continue;
    if (step.durationMs < SLOW_MIN_MS || step.durationMs < typical * SLOW_FACTOR) continue;
    const rate = step.output / (step.durationMs / 1000);
    if (step.output >= 2000 && rate >= 25) continue;
    anomalies.push({
      kind: 'slow',
      severity: 'medium',
      stepIndex: step.index,
      steps: [step.index],
      title: '请求 #' + (step.index + 1) + ' 耗时 ' + seconds(step.durationMs),
      facts: '是 ' + step.model + ' 中位耗时 ' + seconds(typical) + ' 的 ' + (Math.round(step.durationMs / typical * 10) / 10) + ' 倍，但只输出了 ' + tokens(step.output) + ' tokens。',
      cause: '输出不多却很慢，可能是上游排队或长时间推理。如果中转站记录里的首字时间也很长，就是排队或推理阶段的耗时。',
      inferred: true,
    });
  }

  // Context near the model's window.
  if (fold.contextWindow) {
    const near = requests.find((s) => s.prompt >= fold.contextWindow * CONTEXT_WARN);
    if (near) {
      anomalies.push({
        kind: 'context',
        severity: 'medium',
        stepIndex: near.index,
        steps: [near.index],
        title: '上下文接近上限',
        facts: '请求 #' + (near.index + 1) + ' 输入 ' + tokens(near.prompt) + ' tokens，已达上下文窗口 ' + tokens(fold.contextWindow) + ' 的 ' + percent(near.prompt / fold.contextWindow) + '。',
        cause: '继续对话会触发压缩或失败，每次请求的输入费用也随之上升。',
        inferred: false,
      });
    }
  }

  const rank = { high: 0, medium: 1, low: 2 };
  anomalies.sort((a, b) => rank[a.severity] - rank[b.severity] || (a.stepIndex ?? 0) - (b.stepIndex ?? 0));

  const totals = requests.reduce((sum, s) => {
    sum.input += s.input; sum.output += s.output; sum.cacheRead += s.cacheRead; sum.cacheWrite += s.cacheWrite;
    return sum;
  }, { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
  const prompt = totals.input + totals.cacheRead + totals.cacheWrite;
  const models = new Map();
  for (const step of requests) {
    const key = step.provider + '/' + step.model;
    const row = models.get(key) ?? { provider: step.provider, model: step.model, requests: 0 };
    row.requests += 1;
    models.set(key, row);
  }
  const kinds = {};
  for (const anomaly of anomalies) if (anomaly.severity !== 'low') kinds[anomaly.kind] = (kinds[anomaly.kind] ?? 0) + 1;
  const important = anomalies.filter((a) => a.severity !== 'low');
  const summary = {
    requests: requests.length,
    steps: steps.length,
    turns: fold.turns.length,
    ...totals,
    prompt,
    cacheRate: prompt ? totals.cacheRead / prompt : null,
    retries: steps.reduce((n, s) => n + s.retries, 0),
    errors: markers.filter((m) => m.kind === 'error').length,
    aborted: markers.filter((m) => m.kind === 'aborted').length,
    compactions: markers.filter((m) => m.kind === 'compaction').length,
    medianDurationMs: median(requests.map((s) => s.durationMs)),
    firstTime: fold.firstTime,
    lastTime: fold.lastTime,
    contextWindow: fold.contextWindow,
    models: [...models.values()].sort((a, b) => b.requests - a.requests),
    attention: important.length,
    severity: important.some((a) => a.severity === 'high') ? 'high' : important.length ? 'medium' : 'ok',
    quotaBlocked: anomalies.some((a) => a.quota),
    kinds,
    headline: important[0] ? important[0].title : null,
  };
  return { steps, markers: markers.filter((m) => m.kind !== 'prune' || m.tokens >= 2000), anomalies, summary, title: fold.title };
}

function relayOther(row) {
  const other = row?.other;
  return other && typeof other === 'object' && !Array.isArray(other) ? other : {};
}

/**
 * Match requests to relay log rows one-to-one. A match needs the same model, the same output
 * token count (±1), a prompt count that equals one of the accepted sums, and a log time close
 * to the request's end. Anything less certain stays unmatched.
 */
export function matchRelayLogs(steps, rows, { quotaPerUnit = null } = {}) {
  const unit = relayNumber(quotaPerUnit);
  const consumption = rows.filter((row) => relayNumber(row?.type) === 2 || row?.type === undefined);
  const candidates = [];
  for (const step of steps) {
    if (!step.complete || !step.model) continue;
    const prompts = new Set([step.input, step.input + step.cacheRead, step.input + step.cacheRead + step.cacheWrite, step.input + step.cacheWrite]);
    const anchor = step.end ?? step.start;
    if (anchor === null) continue;
    for (let r = 0; r < consumption.length; r += 1) {
      const row = consumption[r];
      if (row.model_name !== step.model) continue;
      const created = relayNumber(row.created_at);
      if (created === null) continue;
      const at = created * 1000;
      if (at < (step.start ?? anchor) - MATCH_BEFORE_MS || at > anchor + MATCH_AFTER_MS) continue;
      const completionTokens = relayNumber(row.completion_tokens);
      const promptTokens = relayNumber(row.prompt_tokens);
      if (completionTokens === null || promptTokens === null || Math.abs(completionTokens - step.output) > 1) continue;
      if (![...prompts].some((p) => Math.abs(promptTokens - p) <= 1)) continue;
      candidates.push({ step: step.index, row: r, distance: Math.abs(at - anchor) });
    }
  }
  candidates.sort((a, b) => a.distance - b.distance);
  const usedSteps = new Set();
  const usedRows = new Set();
  const matches = new Map();
  for (const c of candidates) {
    if (usedSteps.has(c.step) || usedRows.has(c.row)) continue;
    usedSteps.add(c.step);
    usedRows.add(c.row);
    const row = consumption[c.row];
    const other = relayOther(row);
    const quota = relayNumber(row.quota);
    const groupRatio = relayNumber(other.group_ratio);
    const userGroupRatio = relayNumber(other.user_group_ratio);
    const useTime = relayNumber(row.use_time);
    matches.set(c.step, {
      // A relay's current pricing is not historical evidence. Costs always come from
      // the matched log's charged quota, even if its recorded ratios differ today.
      cost: quota !== null && unit !== null && unit > 0 ? relayNumber(quota / unit) : null,
      quota,
      groupRatio,
      userGroupRatio,
      effectiveGroupRatio: userGroupRatio !== null && userGroupRatio >= 0 ? userGroupRatio : groupRatio !== null && groupRatio >= 0 ? groupRatio : null,
      modelRatio: relayNumber(other.model_ratio),
      completionRatio: relayNumber(other.completion_ratio),
      modelPrice: relayNumber(other.model_price),
      billingMode: short(other.billing_mode, 80),
      billingSource: short(other.billing_source, 80),
      useTimeMs: useTime !== null ? relayNumber(useTime * 1000) : null,
      firstTokenMs: relayNumber(other.frt),
      cacheTokens: relayNumber(other.cache_tokens),
      cacheWriteTokens: relayNumber(other.cache_creation_tokens ?? other.cache_write_tokens),
      cacheWrite5mTokens: relayNumber(other.cache_creation_5m_tokens),
      cacheWrite1hTokens: relayNumber(other.cache_creation_1h_tokens),
      cacheRatio: relayNumber(other.cache_ratio),
      cacheWriteRatio: relayNumber(other.cache_creation_ratio),
      cacheWrite5mRatio: relayNumber(other.cache_creation_5m_ratio),
      cacheWrite1hRatio: relayNumber(other.cache_creation_1h_ratio),
      group: text(row.group),
      channel: text(row.channel) ?? relayNumber(row.channel),
      tier: text(other.matched_tier),
      status: text(other.stream_status?.status),
      createdAt: relayNumber(row.created_at),
    });
  }
  return { matches, unmatchedRows: consumption.length - usedRows.size };
}

/** Session reader over DSH's sessionPersistence service; folds are cached per revision. */
export function createSessionSource(getPersistence) {
  const cache = new Map();
  let listInFlight = null;
  const headerOf = (snapshot) => snapshot?.header && typeof snapshot.header === 'object' ? snapshot.header : {};
  const remember = (id, value) => {
    cache.delete(id);
    cache.set(id, value);
    while (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value);
  };
  async function readEvents(persistence, id) {
    if (typeof persistence.open === 'function') {
      const handle = await persistence.open(id, 'read');
      if (!handle) throw new Error('无法打开会话');
      try {
        const { events } = await handle.read(0);
        const inherited = Number.isSafeInteger(handle.inheritedEventCount) ? handle.inheritedEventCount : 0;
        return { events: Array.isArray(events) ? events : [], inherited };
      } finally {
        try { await handle.close(); } catch { /* closing a read handle cannot lose data */ }
      }
    }
    if (typeof persistence.readFrom === 'function') {
      const { events } = await persistence.readFrom(id, 0);
      return { events: Array.isArray(events) ? events : [], inherited: 0 };
    }
    throw new Error('会话服务不支持读取');
  }
  async function load(persistence, snapshot, force) {
    const header = headerOf(snapshot);
    const id = text(header.id);
    if (!id) return null;
    const revision = snapshot.revision ?? null;
    const eventCount = typeof snapshot.eventCount === 'number' ? snapshot.eventCount : null;
    const hit = cache.get(id);
    if (!force && hit && hit.revision === revision && hit.eventCount === eventCount && (revision !== null || eventCount !== null)) return hit;
    const { events, inherited } = await readEvents(persistence, id);
    const analysis = analyzeSession(foldSessionEvents(events, inherited));
    const entry = {
      revision,
      eventCount,
      id,
      title: text(header.title) ?? analysis.title ?? null,
      workspace: text(header.cwd) ?? text(header.workspace),
      parentId: text(header.parentSession) ?? text(header.parentSessionId),
      origin: text(header.origin) ?? (text(header.parentSession) || text(header.parentSessionId) ? 'subagent' : null),
      updatedAt: num(header.updatedAt) ?? analysis.summary.lastTime ?? num(header.createdAt),
      analysis,
    };
    remember(id, entry);
    return entry;
  }
  function persistenceOrNull() {
    try {
      const persistence = getPersistence();
      return persistence && typeof persistence.list === 'function' ? persistence : null;
    } catch {
      return null;
    }
  }
  async function list({ limit = 40, force = false } = {}) {
    const persistence = persistenceOrNull();
    if (!persistence) return { ok: true, status: 'unavailable', reason: 'DSH 没有提供会话服务，无法读取会话记录。', rows: [] };
    if (listInFlight && !force) return listInFlight;
    const work = (async () => {
      const snapshots = await persistence.list();
      const ordered = snapshots
        .filter((s) => text(headerOf(s).id))
        .map((s, i) => ({ s, order: num(headerOf(s).updatedAt) ?? num(headerOf(s).createdAt) ?? -i }))
        .sort((a, b) => b.order - a.order)
        .slice(0, Math.min(LIST_LIMIT_MAX, Math.max(1, limit)));
      const rows = [];
      let skipped = 0;
      // One at a time: DSH keeps a two-entry parse memo between open() and read().
      for (const { s } of ordered) {
        try {
          const entry = await load(persistence, s, false);
          if (entry && entry.analysis.summary.requests > 0) rows.push(rowOf(entry));
        } catch {
          skipped += 1;
        }
      }
      rows.sort((a, b) => (b.lastTime ?? 0) - (a.lastTime ?? 0));
      return { ok: true, status: 'ok', rows, skipped, scanned: ordered.length, total: snapshots.length };
    })();
    listInFlight = work;
    try { return await work; } finally { if (listInFlight === work) listInFlight = null; }
  }
  async function detail(id, { force = false } = {}) {
    const persistence = persistenceOrNull();
    if (!persistence) return { status: 'unavailable', reason: 'DSH 没有提供会话服务，无法读取会话记录。' };
    const wanted = text(id);
    if (!wanted || wanted.length > 200) return { status: 'invalid', reason: '会话 id 无效。' };
    const snapshot = (await persistence.list()).find((s) => text(headerOf(s).id) === wanted);
    if (!snapshot) return { status: 'not-found', reason: '找不到这个会话，可能已被删除。' };
    const entry = await load(persistence, snapshot, force);
    return { status: 'ok', entry };
  }
  return { list, detail };
}

function rowOf(entry) {
  const s = entry.analysis.summary;
  return {
    id: entry.id,
    title: entry.title,
    workspace: entry.workspace,
    origin: entry.origin,
    parentId: entry.parentId,
    firstTime: s.firstTime,
    lastTime: s.lastTime ?? entry.updatedAt,
    requests: s.requests,
    prompt: s.prompt,
    output: s.output,
    cacheRate: s.cacheRate,
    retries: s.retries,
    errors: s.errors,
    models: s.models,
    attention: s.attention,
    severity: s.severity,
    quotaBlocked: s.quotaBlocked,
    kinds: s.kinds,
    headline: s.headline,
  };
}

/** Full diagnosis for one session, with relay rows matched when a panel token is configured. */
export async function buildSessionDetail({ source, api, id, force = false }) {
  const found = await source.detail(id, { force });
  if (found.status !== 'ok') return { ok: true, ...found };
  const entry = found.entry;
  const { steps, markers, anomalies, summary } = entry.analysis;
  const relay = { status: 'skipped', reason: null, matched: 0, eligible: 0, cost: null, currency: null, unmatchedRows: 0, errorRows: [], otherProviders: [], partial: false };
  const out = steps.map((step) => ({ ...step, relay: null }));
  const completed = steps.filter((s) => s.complete && s.model);
  if (api && completed.length) {
    const balance = await api.getBalance({ force: false });
    if (!balance.ok) {
      relay.status = 'unavailable';
      relay.reason = balance.code === 'TOKEN_NOT_CONFIGURED' ? '尚未保存中转站访问令牌，只显示 DSH 本地记录。' : (balance.message || '中转站暂时无法查询。');
    } else {
      const quotaPerUnit = balance.data.quotaPerUnit;
      relay.currency = balance.data.currency;
      const starts = completed.map((s) => s.start ?? s.end);
      const ends = completed.map((s) => s.end ?? s.start);
      const start = Math.floor(Math.min(...starts) / 1000) - 10;
      const end = Math.min(Math.ceil(Math.max(...ends) / 1000) + 120, start + 31 * 86400);
      const models = [...new Set(completed.map((s) => s.model))].slice(0, 6);
      const results = await Promise.all(models.map((model) => api.getLogWindow({ start, end, model, maxPages: RELAY_PAGES, force })));
      const rows = [];
      const failures = [];
      results.forEach((result, i) => {
        if (!result.ok) { failures.push(models[i]); return; }
        rows.push(...result.data.items);
        if (!result.data.complete) relay.partial = true;
      });
      const { matches, unmatchedRows } = matchRelayLogs(out, rows, { quotaPerUnit });
      for (const [index, match] of matches) out[index].relay = match;
      const matchedByPricingKey = new Map();
      for (const step of out) {
        const current = step.relay;
        if (!current || !current.group || current.effectiveGroupRatio === null) continue;
        const key = JSON.stringify([step.provider, step.model, current.group]);
        const previous = matchedByPricingKey.get(key);
        if (previous && previous.relay.effectiveGroupRatio !== current.effectiveGroupRatio) {
          markers.push({
            kind: 'pricing',
            from: previous.relay.effectiveGroupRatio,
            to: current.effectiveGroupRatio,
            group: current.group,
            model: step.model,
            stepIndex: step.index,
            time: step.start,
          });
        }
        matchedByPricingKey.set(key, step);
      }
      markers.sort((a, b) => (a.stepIndex ?? 0) - (b.stepIndex ?? 0) || (a.time ?? 0) - (b.time ?? 0));
      relay.status = failures.length === models.length ? 'unavailable' : 'ok';
      relay.reason = failures.length ? '以下模型的中转站记录未能读取：' + failures.join('、') : null;
      relay.matched = matches.size;
      // A provider with no match at all most likely does not route through this relay; it is
      // reported separately instead of lowering the match rate.
      const providerHits = new Map();
      for (const step of out) if (step.complete && step.model) {
        const row = providerHits.get(step.provider ?? 'unknown') ?? { requests: 0, matched: 0 };
        row.requests += 1;
        if (step.relay) row.matched += 1;
        providerHits.set(step.provider ?? 'unknown', row);
      }
      relay.otherProviders = [...providerHits].filter(([, v]) => v.matched === 0).map(([provider, v]) => ({ provider, requests: v.requests }));
      relay.eligible = [...providerHits.values()].filter((v) => v.matched > 0).reduce((n, v) => n + v.requests, 0);
      relay.unmatchedRows = unmatchedRows;
      const costs = [...matches.values()].map((m) => m.cost).filter((c) => c !== null);
      relay.cost = costs.length ? costs.reduce((a, b) => a + b, 0) : null;
      const errorCounts = new Map();
      for (const row of rows) {
        if (Number(row?.type) !== 5) continue;
        errorCounts.set(row.model_name, (errorCounts.get(row.model_name) ?? 0) + 1);
      }
      relay.errorRows = [...errorCounts].map(([model, count]) => ({ model, count }));
    }
  }
  return {
    ok: true,
    status: 'ok',
    session: { id: entry.id, title: entry.title, workspace: entry.workspace, origin: entry.origin, parentId: entry.parentId },
    summary,
    steps: out,
    markers,
    anomalies,
    relay,
  };
}
