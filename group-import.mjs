import { randomBytes, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const PLUGIN = '@deepseek-ai/dsh-llm-pi-ai';
const ORIGIN = 'https://api.123336.xyz';
const MODELS_URL = `${ORIGIN}/v1/models`;
const APIS = new Set(['openai-responses', 'openai-completions', 'anthropic-messages']);
const RESERVED = new Set(Object.getOwnPropertyNames(Object.prototype).concat('prototype', '__proto__'));
const TTL = 5 * 60_000;
const CAPACITY = 20;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const refName = (value) => typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(value);
const providerName = (value) => typeof value === 'string' && /^[a-z][a-z0-9-]{0,62}$/.test(value) && !RESERVED.has(value);
const plainBody = (body, fields) => record(body) && Object.keys(body).every((key) => fields.includes(key));
const validKey = (value) => typeof value === 'string' && value.length > 0 && value.length <= 8192 && !/\s|[\u0000-\u001f\u007f-\u009f]/u.test(value);
function safeText(value, secret = '') {
  return typeof value === 'string' && value.length > 0 && value.length <= 200
    && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)
    && !(secret && value.includes(secret))
    && !/(?:\bBearer\s|\b(?:sk[-_]|nap_|sess[-_]|ghp_)[A-Za-z0-9_-]{8,}|\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.|(?:api[_ -]?key|password|secret|authorization|access[_ -]?token)\s*[:=])/iu.test(value);
}
class ImportError extends Error {
  constructor(code, status, message) { super(message); this.code = code; this.status = status; }
}
const problem = (code, status, message) => { throw new ImportError(code, status, message); };
const failure = (error) => error instanceof ImportError
  ? { ok: false, code: error.code, status: error.status, message: error.message }
  : { ok: false, code: 'IMPORT_FAILED', status: 500, message: '导入操作失败，请重试或检查本地服务。' };
const invalid = () => problem('INVALID_PARAMS', 400, '导入参数无效。');

/**
 * Host-only two-phase importer. Never reads site token secrets. getEditor should
 * be () => ctx.get('configEditor'); credentials is ctx.credentials. The exact
 * Loader entry and detached raw route baseline stay inside the ticket map.
 * CSRF/origin checks and explicit user confirmation belong to the HTTP host.
 */
export function createGroupImporter({ getEditor, credentials, getApi, fetchImpl = globalThis.fetch } = {}) {
  const tickets = new Map();
  const requests = new Set();
  let disposed = false;
  let queue = Promise.resolve();

  function alive() { if (disposed) problem('DISPOSED', 410, '导入服务已关闭。'); }
  function editorTarget() {
    alive();
    const editor = getEditor?.();
    if (!editor || typeof editor.entries !== 'function' || typeof editor.edit !== 'function') {
      problem('EDITOR_UNAVAILABLE', 503, '当前配置编辑服务不可用。');
    }
    const matches = Array.from(editor.entries()).filter((entry) => entry?.options?.name === PLUGIN);
    if (matches.length !== 1) problem('TARGET_UNAVAILABLE', 409, '需要唯一且可编辑的 Pi AI 配置条目。');
    const entry = matches[0];
    if (!entry || entry.fiber === undefined || typeof entry.options.id !== 'string') {
      problem('TARGET_UNAVAILABLE', 409, 'Pi AI 配置条目当前不可编辑。');
    }
    const config = entry.options.config ?? {};
    if (!record(config) || (config.providers !== undefined && !record(config.providers))) {
      problem('CONFIG_INVALID', 409, '现有提供商配置结构不受支持。');
    }
    return { editor, entry, config };
  }
  function route(config, id) {
    return own(config.providers ?? {}, id) ? config.providers[id] : undefined;
  }
  function assertBaseline(state, target, current = target.config) {
    // Cordis wraps the same service in a fresh proxy on each ctx.get().
    if (target.entry !== state.entry || target.entry.options.id !== state.entryId || !record(current)
      || (current.providers !== undefined && !record(current.providers))
      || !isDeepStrictEqual(structuredClone(route(current, state.providerId)), state.baseline)) {
      problem('CONFIG_CONFLICT', 409, '目标配置已变化，请重新预览。');
    }
  }
  function prune() {
    for (const [id, state] of tickets) if (state.expires <= Date.now()) tickets.delete(id);
  }
  async function catalog() {
    try {
      const { config } = editorTarget();
      const targets = [];
      for (const [id, provider] of Object.entries(config.providers ?? {})) {
        if (!providerName(id) || !record(provider)) continue;
        let configured = false;
        if (refName(provider.apiKeyEnv) && typeof credentials?.describe === 'function') {
          configured = (await credentials.describe(provider.apiKeyEnv))?.configured === true;
        }
        targets.push({ id, displayName: safeText(provider.displayName) ? provider.displayName : id,
          api: APIS.has(provider.api) ? provider.api : '',
          modelCount: Array.isArray(provider.models) ? provider.models.length : 0,
          credentialConfigured: configured });
      }
      alive();
      return { ok: true, available: true, targets };
    } catch (error) {
      return { ok: true, available: false, reason: error instanceof ImportError ? error.message : '无法读取本地提供商配置。', targets: [] };
    }
  }
  async function tokenMetadata(id) {
    const api = getApi?.();
    if (typeof api?.getPage !== 'function') problem('SOURCE_UNAVAILABLE', 503, '站点令牌列表服务不可用。');
    for (let page = 1; page <= 10; page += 1) {
      alive();
      const result = await api.getPage('tokens', { page, pageSize: 100 });
      if (result?.ok !== true) problem('SOURCE_UNAVAILABLE', 502, '无法读取站点令牌元数据。');
      const items = Array.isArray(result.data) ? result.data : result.data?.items;
      if (!Array.isArray(items)) problem('SOURCE_INVALID', 502, '站点令牌列表格式无效。');
      const token = items.slice(0, 100).find((item) => record(item) && String(item.id) === String(id));
      // Intentionally select only name/group. In particular never touch key/token.
      if (token) return { name: token.name, group: token.group };
      const total = result.data?.total;
      if (items.length < 100 || (Number.isSafeInteger(total) && total <= page * 100)) break;
    }
    problem('TOKEN_NOT_FOUND', 404, '未在前 10 页中找到所选站点令牌，请刷新列表。');
  }
  async function discover(key) {
    const controller = new AbortController();
    requests.add(controller);
    let timer;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new ImportError('MODELS_TIMEOUT', 504, '模型发现请求已超过 20 秒。'));
        }, 20_000);
      });
      return await Promise.race([timeout, (async () => {
        const response = await fetchImpl(MODELS_URL, { method: 'GET',
          headers: { Accept: 'application/json', Authorization: `Bearer ${key}` },
          redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller.signal });
        if (response?.redirected || (response?.status >= 300 && response?.status < 400)
          || (response?.url && response.url !== MODELS_URL)) {
          problem('MODELS_REDIRECT_BLOCKED', 502, '已阻止模型发现请求重定向。');
        }
        if (!response?.ok) problem('MODELS_UNAVAILABLE', 502, '模型发现失败，请检查所填 API Key 和站点服务。');
        let data;
        if (typeof response.text === 'function') {
          const text = await response.text();
          if (text.length > 4_000_000) problem('MODELS_INVALID', 502, '模型列表响应过大。');
          data = JSON.parse(text);
        } else data = await response.json();
        if (!Array.isArray(data?.data)) problem('MODELS_INVALID', 502, '模型列表格式无效。');
        const ids = [...new Set(data.data.slice(0, 10_000)
          .map((item) => record(item) ? item.id : undefined).filter((id) => safeText(id, key)))].slice(0, 200);
        if (!ids.length) problem('MODELS_EMPTY', 502, '没有发现可安全导入的模型。');
        return ids;
      })()]);
    } catch (error) {
      if (error instanceof ImportError) throw error;
      problem('MODELS_UNAVAILABLE', 502, '无法读取模型列表，请检查网络和 API Key。');
    } finally { clearTimeout(timer); requests.delete(controller); }
  }
  async function preview(body) {
    try {
      alive();
      if (!plainBody(body, ['tokenId', 'providerId', 'displayName', 'api', 'apiKey', 'models', 'replaceExisting'])
        || (body.displayName !== undefined && typeof body.displayName !== 'string')
        || !(typeof body.tokenId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(body.tokenId)
          || Number.isSafeInteger(body.tokenId) && body.tokenId >= 0)
        || !providerName(body.providerId) || !APIS.has(body.api)
        || (body.replaceExisting !== undefined && typeof body.replaceExisting !== 'boolean')
        || (body.apiKey !== undefined && body.apiKey !== '' && !validKey(body.apiKey))
        || (body.models !== undefined && (!Array.isArray(body.models) || !body.models.length
          || body.models.length > 200 || !body.models.every((id) => safeText(id))))) invalid();
      const { entry, config } = editorTarget();
      const existing = route(config, body.providerId);
      const baseline = structuredClone(existing);
      if (existing !== undefined) {
        if (!body.replaceExisting) problem('TARGET_EXISTS', 409, '目标提供商已存在；需明确确认更新后重新预览。');
        if (!record(existing)) problem('CONFIG_INVALID', 409, '目标提供商配置结构不受支持。');
        if (existing.api !== body.api) problem('PROTOCOL_CONFLICT', 409, '不能更改现有提供商协议，请使用新的提供商 ID。');
        if (![ORIGIN, `${ORIGIN}/`, `${ORIGIN}/v1`, `${ORIGIN}/v1/`].includes(existing.baseURL)) {
          problem('ENDPOINT_CONFLICT', 409, '不能接管非本站固定地址的提供商，请使用新的提供商 ID。');
        }
        if (existing.models !== undefined && (!Array.isArray(existing.models)
          || !existing.models.every((model) => record(model) && typeof model.id === 'string'))) {
          problem('CONFIG_INVALID', 409, '现有模型配置结构不受支持。');
        }
      }
      const metadata = await tokenMetadata(body.tokenId);
      let key = body.apiKey || '';
      const keySource = key ? 'input' : 'existing';
      if (!key && refName(existing?.apiKeyEnv) && typeof credentials?.resolve === 'function') {
        key = (await credentials.resolve(existing.apiKeyEnv))?.value ?? '';
      }
      if (!key) problem('KEY_REQUIRED', 400, '请填写 API Key；此操作不会从站点获取令牌密钥。');
      if (!validKey(key)) problem('KEY_INVALID', 400, 'API Key 格式无效。');
      if (keySource === 'input' && typeof credentials?.set !== 'function') {
        problem('CREDENTIALS_UNAVAILABLE', 503, '本地凭据写入服务不可用。');
      }
      const customName = body.displayName?.trim();
      if (customName && !safeText(customName, key)) problem('INVALID_DISPLAY_NAME', 400, '显示名称最多 200 个字符，请勿包含凭据或控制字符。');
      const discovered = await discover(key);
      const models = body.models === undefined ? discovered : [...new Set(body.models)];
      if (!models.every((id) => discovered.includes(id))) problem('MODELS_NOT_FOUND', 400, '所选模型不在本次发现的清单中。');
      const defaultName = existing ? existing.displayName : metadata.name;
      const displayName = customName || (safeText(defaultName, key) ? defaultName : body.providerId);
      const group = safeText(metadata.group, key) ? metadata.group : '';
      const baseURL = existing?.baseURL ?? (body.api === 'anthropic-messages' ? ORIGIN : `${ORIGIN}/v1`);
      alive();
      const expires = Date.now() + TTL;
      const ticket = randomUUID();
      const view = { providerId: body.providerId, displayName, group, api: body.api, baseURL,
        models, mode: existing === undefined ? 'add' : 'update', keySource,
        credentialConfigured: true, expiresAt: new Date(expires).toISOString() };
      prune();
      while (tickets.size >= CAPACITY) tickets.delete(tickets.keys().next().value);
      tickets.set(ticket, { entry, entryId: entry.options.id, baseline, providerId: body.providerId, view,
        key: keySource === 'input' ? key : undefined, expires });
      return { ok: true, ticket, preview: structuredClone(view) };
    } catch (error) { return failure(error); }
  }
  async function writeTicket(state) {
    let attemptedCredential = false;
    try {
      alive();
      const target = editorTarget();
      assertBaseline(state, target);
      let credentialRef = state.baseline?.apiKeyEnv;
      if (state.view.keySource === 'input') {
        // A fresh ref prevents an old ticket from overwriting another route's key.
        credentialRef = `DSH_ST_PROVIDER_${randomBytes(5).toString('hex').toUpperCase()}`;
        attemptedCredential = true;
        await credentials.set(credentialRef, state.key);
      }
      alive();
      const expected = { ...(state.baseline ?? {}), displayName: state.view.displayName,
        api: state.view.api, baseURL: state.view.baseURL, apiKeyEnv: credentialRef };
      const models = structuredClone(state.baseline?.models ?? []);
      const existingIds = new Set(models.map((model) => model.id));
      for (const id of state.view.models) if (!existingIds.has(id)) {
        models.push({ id, name: id, ...structuredClone(state.modelOptions) }); existingIds.add(id);
      }
      expected.models = models;
      await target.editor.edit(state.entry, (current) => {
        assertBaseline(state, editorTarget(), current);
        return { ...current, providers: { ...(current.providers ?? {}), [state.providerId]: expected } };
      });
      const readback = editorTarget();
      if (readback.entry.options.id !== state.entryId
        || !isDeepStrictEqual(route(readback.config, state.providerId), expected)) {
        problem('READBACK_FAILED', 500, '配置写入后的核对未通过，请检查提供商设置。');
      }
      return { ok: true, result: { ...structuredClone(state.view), registered: null,
        status: 'saved', verification: 'unverified' }, message: '提供商配置已保存；运行时注册和实际模型调用尚未验证。' };
    } catch (error) {
      const result = failure(error);
      if (attemptedCredential) result.message = '配置失败，可能保留未引用本地凭据；请检查提供商设置后重新预览。';
      return result;
    } finally { state.key = undefined; }
  }
  function commit(body) {
    try {
      alive();
      if (!plainBody(body, ['ticket', 'models', 'modelOptions']) || typeof body.ticket !== 'string') invalid();
      prune();
      const state = tickets.get(body.ticket);
      if (!state) problem('TICKET_INVALID', 409, '预览票据已失效或已使用，请重新预览。');
      // The discovery ticket owns the authoritative allowlist; never accept an
      // arbitrary model supplied after discovery or treat an empty choice as all.
      const selected = body.models;
      if (!Array.isArray(selected) || !selected.length || selected.length > 200 || !selected.every((id) => typeof id === 'string' && state.view.models.includes(id))) {
        problem('MODELS_NOT_SELECTED', 400, '请至少勾选一个已读取的模型；不能导入列表以外的模型。');
      }
      // Legacy clients omit modelOptions; do not silently change their imports.
      const options = body.modelOptions;
      if (options !== undefined) {
        if (!plainBody(options, ['input', 'reasoningEfforts'])) invalid();
        const { input, reasoningEfforts: levels } = options;
        if (!Array.isArray(input) || !input.length || input.length > 2 || new Set(input).size !== input.length
          || !input.every(type => type === 'text' || type === 'image')) invalid();
        if (levels !== false && (!plainBody(levels, ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'])
          || !Object.keys(levels).some(level => level !== 'off')
          || !Object.entries(levels).every(([level, value]) => (level === 'off' && value === null)
            || (safeText(value, state.key) && value.trim() === value)))) invalid();
      }
      // Consume synchronously, before joining the serial queue. Never retry a write.
      tickets.delete(body.ticket);
      const chosen = { ...state, modelOptions: structuredClone(options), view: { ...state.view, models: [...new Set(selected)] } };
      state.key = undefined;
      const operation = queue.then(() => writeTicket(chosen));
      queue = operation.then(() => undefined, () => undefined);
      return operation;
    } catch (error) { return Promise.resolve(failure(error)); }
  }
  function dispose() {
    disposed = true;
    tickets.clear();
    for (const controller of requests) controller.abort();
    requests.clear();
  }
  return Object.freeze({ catalog, preview, commit, dispose });
}
