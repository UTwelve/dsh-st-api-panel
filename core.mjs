import { createHash } from 'node:crypto';
import { isIP } from 'node:net';

const BASE_URL = 'https://api.123336.xyz';
const TTL_MS = 30_000;
const TIMEOUT_MS = 20_000;
const MAX_RESPONSE_CHARS = 4_000_000;
const MAX_CACHE_ENTRIES = 128;
const REDACTED = '[REDACTED]';
const DEFINITIONS = Object.freeze({
  site_status: ['/api/status', false],
  profile: ['/api/user/self', true],
  models: ['/api/user/models', true],
  pricing: ['/api/pricing', false],
  api_token_metadata: ['/api/token/', true],
  usage_stats: ['/api/log/self/stat', true],
  usage_logs: ['/api/log/self', true],
  usage_series: ['/api/data/self', true],
  subscription: ['/api/subscription/self', true],
  topups: ['/api/user/topup/self', true],
  pat_scopes: ['/api/user/access_tokens/scopes', true],
});
const PAGE_RESOURCES = Object.freeze({ logs: 'usage_logs', tokens: 'api_token_metadata', topups: 'topups' });
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const clone = (value) => structuredClone(value);
const failure = (code, message, status = 0) => ({ ok: false, status, data: null, message, code });
const invalidParams = () => failure('INVALID_PARAMS', '参数无效：页码须为 1–10000，分页大小须为 1–100，日期须为 1–30 天；筛选仅适用于日志。');

function number(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function count(value) {
  const parsed = number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}
function divide(value, unit) {
  const parsed = number(value);
  return parsed === null || unit === null || unit <= 0 ? null : number(parsed / unit);
}
function normalizeKey(key) {
  return key.replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2').replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[-\s]/g, '_').toLowerCase();
}
function sensitiveKey(key, value, inPermissions) {
  const name = normalizeKey(key);
  const compact = name.replaceAll('_', '');
  // Capability booleans are metadata, even when named secret_view or token_read.
  if (inPermissions && typeof value === 'boolean') return false;
  if (/(?:password|passwd|secret|credential)/.test(name)) return true;
  if (/^(?:apikeys?|accesstoken|refreshtoken|idtoken|authtoken|bearertoken|allowips|allowedips|ipaddress|ipaddresses|emailaddress)$/.test(compact)) return true;
  if (/^(?:key|keys|api_key|token|access_token|refresh_token|id_token|pat|authorization|proxy_authorization|cookie|set_cookie|session|session_id|sid|token_ref|csrf|csrf_token|otp|recovery_codes?)$/.test(name)) return true;
  if (/(?:^|_)(?:keys?|token|api_key|access_token|refresh_token|auth_token|bearer_token|private_key|public_key)$/.test(name)) return true;
  if (/(?:^|_)(?:ip|ips|ip_address|ip_addresses|ipv4|ipv6|email|e_mail|phone|mobile|telephone)(?:_|$)/.test(name)) return true;
  if (/(?:^|_)(?:trade|order|transaction|invoice)(?:_?(?:no|number|id|ref|reference))$/.test(name)) return true;
  return /^(?:payment_url|pay_link|pay_url|notify_url|return_url|aff_code)$/.test(name);
}
function scrubString(value, token) {
  let text = token ? value.split(token).join(REDACTED) : value;
  text = text
    .replace(/\bBearer\s+[^\s"'<>;,]+/gi, `Bearer ${REDACTED}`)
    .replace(/\b(?:sk[-_]|nap_|sess[-_]|ghp_)[A-Za-z0-9_-]{8,}\b/g, REDACTED)
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, REDACTED)
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, REDACTED)
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, (candidate) => isIP(candidate) ? REDACTED : candidate)
    .replace(/(?:[0-9a-f]{0,4}:){2,}[0-9a-f:.%]*/gi, (candidate) => isIP(candidate) ? REDACTED : candidate)
    .replace(/\b(?:password|passwd|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|secret|trade[_ -]?no|out[_ -]?trade[_ -]?no|order[_ -]?(?:id|no|number))\s*[:=]\s*[^\s,;"'<>]+/gi, REDACTED);
  return text;
}
function parseEmbedded(value) {
  let current = value.trim();
  for (let attempt = 0; attempt < 6 && typeof current === 'string'; attempt += 1) {
    if (!/^[\[{"\\]/.test(current)) break;
    try {
      const parsed = JSON.parse(current);
      if (typeof parsed !== 'string') return { parsed: true, value: parsed };
      if (parsed === current) break;
      current = parsed;
    } catch {
      // Some New API installations double-escape the JSON stored in log.other.
      const unescaped = current.replace(/\\"/g, '"');
      if (unescaped === current) break;
      current = unescaped;
    }
  }
  return { parsed: false };
}
function sanitize(value, token, key = '', inPermissions = false, depth = 0) {
  if (depth > 32) return REDACTED;
  if (typeof value === 'string') {
    const embedded = parseEmbedded(value);
    if (embedded.parsed) return sanitize(embedded.value, token, key, inPermissions, depth + 1);
    // Opaque log JSON cannot be inspected safely; never forward its raw contents.
    if (normalizeKey(key) === 'other' && value.trim()) return REDACTED;
    return scrubString(value, token);
  }
  if (Array.isArray(value)) return value.map((item) => sanitize(item, token, '', inPermissions, depth + 1));
  if (record(value)) {
    const result = {};
    for (const [childKey, child] of Object.entries(value)) {
      const permissions = inPermissions || /^(?:permissions?|admin_permissions)$/.test(normalizeKey(childKey));
      if (sensitiveKey(childKey, child, permissions)) continue;
      const safeKey = scrubString(childKey, token);
      if (safeKey === '__proto__' || safeKey === 'constructor' || safeKey === 'prototype') continue;
      result[safeKey] = sanitize(child, token, childKey, permissions, depth + 1);
    }
    return result;
  }
  return value;
}
function validObject(options, allowed) {
  return record(options) && Object.keys(options).every((key) => allowed.includes(key));
}
function validInteger(value, min, max) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}
function validFilter(value) {
  return typeof value === 'string' && value.length <= 200 && !/[\u0000-\u001f\u007f]/.test(value);
}
function getPeriod(days) {
  const end = Math.floor(Date.now() / 1000);
  return { start: end - days * 86_400, end };
}
function summarize(results) {
  const data = (label) => results[label]?.ok ? results[label].data : null;
  const site = data('site_status');
  const profile = data('profile');
  const stats = data('usage_stats');
  const topups = data('topups');
  const rawUnit = number(site?.quota_per_unit);
  const unit = rawUnit !== null && rawUnit > 0 ? rawUnit : null;
  const total = (value) => count(value?.total) ?? (Array.isArray(value) ? value.length : Array.isArray(value?.items) ? value.items.length : null);
  let pageMoney = null;
  if (Array.isArray(topups?.items)) {
    pageMoney = 0;
    for (const item of topups.items) {
      if (item?.status !== 'success') continue;
      const money = number(item.money);
      if (money === null) { pageMoney = null; break; }
      pageMoney += money;
    }
    pageMoney = number(pageMoney);
  }
  return {
    quotaPerUnit: unit,
    currency: typeof site?.currency === 'string' && site.currency ? site.currency
      : typeof site?.quota_display_type === 'string' && site.quota_display_type ? site.quota_display_type : null,
    balance: divide(profile?.quota, unit),
    used: divide(profile?.used_quota, unit),
    requestCount: count(profile?.request_count),
    modelsCount: Array.isArray(data('models')) ? data('models').length : null,
    tokenCount: total(data('api_token_metadata')),
    logCount: total(data('usage_logs')),
    periodCost: divide(stats?.quota, unit),
    topupCount: total(topups),
    topupPageMoney: pageMoney,
  };
}

/**
 * A fixed-origin, GET-only ST API reader. No real request occurs at construction.
 * getToken may be synchronous or asynchronous. Never return this host-only callback
 * or its value to a client. Results are fresh copies of sanitized JSON snapshots.
 * Missing summary values are null. Page boundaries are inclusive: page 1..10000,
 * pageSize 1..100, days 1..30. Invalid input returns INVALID_PARAMS without I/O.
 */
export function createPanelApi({ getToken, fetchImpl = globalThis.fetch, baseUrl = BASE_URL } = {}) {
  if (baseUrl !== BASE_URL && baseUrl !== `${BASE_URL}/`) throw new TypeError('仅允许固定 ST API HTTPS 源。');
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl 必须为函数。');
  if (getToken !== undefined && typeof getToken !== 'function') throw new TypeError('getToken 必须为函数。');

  let active = 0;
  const waiters = [];
  const cache = new Map();
  const inFlight = new Map();
  async function limited(work) {
    if (active >= 3) await new Promise((resolve) => waiters.push(resolve));
    else active += 1;
    try { return await work(); }
    finally {
      const next = waiters.shift();
      if (next) next();
      else active -= 1;
    }
  }
  async function credentials() {
    let candidate;
    try { candidate = await getToken?.(); }
    catch { return { token: '', fingerprint: 'unavailable', error: failure('TOKEN_UNAVAILABLE', '无法读取访问令牌，请检查插件凭据配置。') }; }
    if (candidate === undefined || candidate === null || candidate === '') {
      return { token: '', fingerprint: 'missing', error: failure('TOKEN_NOT_CONFIGURED', '尚未配置 ST API 访问令牌；公开站点和价格信息仍可使用。') };
    }
    if (typeof candidate !== 'string' || candidate.length > 8192 || !candidate.trim() || /[\r\n\u0000-\u001f\u007f]/.test(candidate) || /\s/.test(candidate.trim())) {
      return { token: '', fingerprint: 'invalid', error: failure('TOKEN_INVALID', '访问令牌格式无效，请检查插件凭据配置。') };
    }
    const token = candidate.trim();
    return { token, fingerprint: createHash('sha256').update(token).digest('hex'), error: null };
  }
  function memo(key, force, work) {
    // A forced refresh joins an existing refresh, but never returns a stale cache.
    if (inFlight.has(key)) return inFlight.get(key).then(clone);
    const hit = cache.get(key);
    if (!force && hit && hit.expires > Date.now()) return Promise.resolve(clone(hit.value));
    const task = Promise.resolve().then(work).then((value) => {
      cache.delete(key);
      cache.set(key, { value, expires: Date.now() + TTL_MS });
      while (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
      return value;
    }).finally(() => inFlight.delete(key));
    inFlight.set(key, task);
    return task.then(clone);
  }
  async function request(label, params, auth) {
    const definition = DEFINITIONS[label];
    if (!definition) return invalidParams();
    if (definition[1] && auth.error) return clone(auth.error);
    return limited(async () => {
      const url = new URL(definition[0], BASE_URL);
      for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));
      const headers = { Accept: 'application/json' };
      if (definition[1]) headers.Authorization = `Bearer ${auth.token}`;
      const controller = new AbortController();
      let timer;
      let timedOut = false;
      let status = 0;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          controller.abort();
          reject(new Error('PANEL_TIMEOUT'));
        }, TIMEOUT_MS);
      });
      try {
        return await Promise.race([timeout, (async () => {
          const response = await fetchImpl(url.href, { method: 'GET', headers, redirect: 'error', signal: controller.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
          status = Number.isInteger(response?.status) ? response.status : 0;
          if (response?.redirected || (status >= 300 && status < 400)) return failure('REDIRECT_BLOCKED', '已阻止 API 重定向。', status);
          if (response?.url) {
            let responseUrl;
            try { responseUrl = new URL(response.url); } catch { return failure('INVALID_RESPONSE', 'API 响应地址无效。', status); }
            if (responseUrl.origin !== BASE_URL || responseUrl.pathname !== url.pathname) return failure('REDIRECT_BLOCKED', '已阻止非预期来源的 API 响应。', status);
          }
          if (status === 401) return failure('INVALID_TOKEN', '访问令牌无效或已过期。', status);
          const text = await response.text();
          if (typeof text !== 'string' || text.length > MAX_RESPONSE_CHARS) return failure('INVALID_RESPONSE', 'API 响应过大或格式无效。', status);
          let payload;
          try { payload = JSON.parse(text); }
          catch { return failure('NON_JSON_RESPONSE', 'API 返回了非 JSON 响应。', status); }
          if (status === 403) {
            const sessionRequired = payload?.code === 'AUTH_SESSION_REQUIRED';
            return failure(sessionRequired ? 'AUTH_SESSION_REQUIRED' : 'FORBIDDEN', sessionRequired ? '此接口需要控制台登录会话，当前访问令牌无法查看。' : '当前访问令牌没有此接口的读取权限。', status);
          }
          if (status < 200 || status >= 300) return failure('HTTP_ERROR', 'API 请求失败，请稍后重试。', status);
          if (!record(payload)) return failure('INVALID_RESPONSE', 'API 响应结构无效。', status);
          if (payload.success === false) {
            const invalidToken = /(?:invalid|expired|revoked|unauthorized)[ _-]*(?:access[ _-]*)?token|token[^\n]{0,40}(?:invalid|expired|revoked)|(?:令牌|token).{0,12}(?:无效|过期)|(?:无效|过期).{0,12}(?:令牌|token)/i.test(`${payload.code ?? ''} ${payload.message ?? ''}`);
            return failure(invalidToken ? 'INVALID_TOKEN' : 'API_ERROR', invalidToken ? '访问令牌无效或已过期。' : 'API 未能完成此项查询。', status);
          }
          if (!hasOwn(payload, 'data')) return failure('INVALID_RESPONSE', 'API 响应缺少 data。', status);
          let rawData = payload.data;
          if (label === 'pricing') {
            rawData = { models: Array.isArray(payload.data) ? payload.data : [] };
            for (const [key, value] of Object.entries(payload)) {
              if (!['data', 'success', 'message', 'code', 'models'].includes(key)) rawData[key] = value;
            }
          }
          return { ok: true, status, data: sanitize(rawData, auth.token), message: '' };
        })()]);
      } catch {
        return failure(timedOut ? 'TIMEOUT' : 'NETWORK_ERROR', timedOut ? 'API 请求已超过 20 秒。' : '无法连接 ST API；请检查网络。', status);
      } finally { clearTimeout(timer); }
    });
  }

  async function getOverview(options = {}) {
    if (!validObject(options, ['days', 'force'])) return invalidParams();
    const { days = 7, force = false } = options;
    if (!validInteger(days, 1, 30) || typeof force !== 'boolean') return invalidParams();
    const auth = await credentials();
    return memo(JSON.stringify(['overview', days, auth.fingerprint]), force, async () => {
      const period = getPeriod(days);
      const window = { start_timestamp: period.start, end_timestamp: period.end };
      const entries = await Promise.all(Object.keys(DEFINITIONS).map(async (label) => {
        let params = {};
        if (['usage_stats', 'usage_logs', 'usage_series'].includes(label)) params = { ...window };
        if (['api_token_metadata', 'usage_logs', 'topups'].includes(label)) params = { p: 1, page_size: 20, ...params };
        return [label, await request(label, params, auth)];
      }));
      const results = Object.fromEntries(entries);
      return { checkedAt: new Date().toISOString(), baseUrl: BASE_URL, days, period, results, summary: summarize(results) };
    });
  }
  async function getPage(resource, options = {}) {
    if (typeof resource !== 'string' || !hasOwn(PAGE_RESOURCES, resource) || !validObject(options, ['page', 'pageSize', 'days', 'model', 'tokenName', 'force'])) return invalidParams();
    const { page = 1, pageSize = 20, days = 7, model = '', tokenName = '', force = false } = options;
    if (!validInteger(page, 1, 10000) || !validInteger(pageSize, 1, 100) || !validInteger(days, 1, 30) || !validFilter(model) || !validFilter(tokenName) || typeof force !== 'boolean' || (resource !== 'logs' && (model !== '' || tokenName !== ''))) return invalidParams();
    const auth = await credentials();
    return memo(JSON.stringify(['page', resource, page, pageSize, days, model, tokenName, auth.fingerprint]), force, () => {
      const params = { p: page, page_size: pageSize };
      if (resource === 'logs') {
        const period = getPeriod(days);
        params.start_timestamp = period.start;
        params.end_timestamp = period.end;
        if (model) params.model_name = model;
        if (tokenName) params.token_name = tokenName;
      }
      return request(PAGE_RESOURCES[resource], params, auth);
    });
  }
  /** Balance only: two light requests, cached like everything else. Used by the sidebar button. */
  async function getBalance(options = {}) {
    if (!validObject(options, ['force'])) return invalidParams();
    const { force = false } = options;
    if (typeof force !== 'boolean') return invalidParams();
    const auth = await credentials();
    if (auth.error) return clone(auth.error);
    return memo(JSON.stringify(['balance', auth.fingerprint]), force, async () => {
      const [site, profile] = await Promise.all([request('site_status', {}, auth), request('profile', {}, auth)]);
      if (!profile.ok) return profile;
      const rawUnit = site.ok ? number(site.data?.quota_per_unit) : null;
      const unit = rawUnit !== null && rawUnit > 0 ? rawUnit : null;
      const currency = site.ok ? (typeof site.data?.quota_display_type === 'string' && site.data.quota_display_type ? site.data.quota_display_type : null) : null;
      return { ok: true, status: 200, message: '', data: { balance: divide(profile.data?.quota, unit), quota: number(profile.data?.quota), quotaPerUnit: unit, currency, checkedAt: new Date().toISOString() } };
    });
  }
  /**
   * Consumption and error logs inside an absolute window, up to maxPages of 100 rows.
   * `complete` is false when the window held more rows than were read.
   */
  async function getLogWindow(options = {}) {
    if (!validObject(options, ['start', 'end', 'model', 'maxPages', 'force'])) return invalidParams();
    const { start, end, model = '', maxPages = 10, force = false } = options;
    const now = Math.floor(Date.now() / 1000);
    if (!validInteger(start, 1, now + 3600) || !validInteger(end, start, now + 3600) || end - start > 31 * 86_400 || !validFilter(model) || !validInteger(maxPages, 1, 20) || typeof force !== 'boolean') return invalidParams();
    const auth = await credentials();
    if (auth.error) return clone(auth.error);
    return memo(JSON.stringify(['window', start, end, model, maxPages, auth.fingerprint]), force, async () => {
      const items = [];
      let total = null;
      for (let page = 1; page <= maxPages; page += 1) {
        const params = { p: page, page_size: 100, start_timestamp: start, end_timestamp: end };
        if (model) params.model_name = model;
        const result = await request('usage_logs', params, auth);
        if (!result.ok) {
          if (page === 1) return result;
          break;
        }
        const pageItems = Array.isArray(result.data?.items) ? result.data.items : [];
        total = count(result.data?.total) ?? total;
        items.push(...pageItems);
        if (pageItems.length < 100 || (total !== null && items.length >= total)) break;
      }
      return { ok: true, status: 200, message: '', data: { items, total, complete: total === null ? true : items.length >= total } };
    });
  }
  return Object.freeze({ getOverview, getPage, getBalance, getLogWindow });
}
