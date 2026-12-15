import { createPanelApi } from './core.mjs';
import { createGroupImporter } from './group-import.mjs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { buildSessionDetail, createSessionSource } from './sessions.mjs';

export const name = 'st-api-panel';
export const inject = ['webServer', 'connection', 'credentials'];
export const CREDENTIAL_REF = 'DSH_ST_API_PANEL_TOKEN';
export const BASE_URL = 'https://api.123336.xyz';
const PREFIX = '/dsh-st-api-panel';
const TOKEN_PATTERN = /^nap_[A-Za-z0-9]{30,128}$/;

function send(res, status, value) {
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    vary: 'Cookie, Authorization',
  });
  res.end(JSON.stringify(value));
}

async function readJson(req, limit = 4096) {
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
    const error = new Error('请使用 JSON 提交本地配置。');
    error.status = 415;
    throw error;
  }
  const parts = [];
  let size = 0;
  for await (const part of req) {
    const bytes = Buffer.isBuffer(part) ? part : Buffer.from(part);
    size += bytes.length;
    if (size > limit) {
      const error = new Error('配置内容过长。');
      error.status = 413;
      throw error;
    }
    parts.push(bytes);
  }
  try {
    const value = JSON.parse(Buffer.concat(parts).toString('utf8'));
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
    return value;
  } catch {
    const error = new Error('配置 JSON 无效。');
    error.status = 400;
    throw error;
  }
}

export function apply(ctx) {
  let disposed = false;
  // Obtained only through the owner-authenticated, no-CORS catalog GET. A custom
  // header cannot be attached by a cross-origin HTML form; preflights are not allowed.
  const importCsrf = randomBytes(32).toString('hex');
  let importCsrfExpires = 0;
  const buildApi = () => createPanelApi({
    baseUrl: BASE_URL,
    getToken: async () => (await ctx.credentials.resolve(CREDENTIAL_REF))?.value,
  });
  let api = buildApi();
  const importer = createGroupImporter({
    getEditor: () => typeof ctx.get === 'function' ? ctx.get('configEditor') : undefined,
    credentials: ctx.credentials,
    getApi: () => api,
  });
  // Session records are an optional host service; without it the session view shows an empty state.
  const sessions = createSessionSource(() => (typeof ctx.get === 'function' ? ctx.get('sessionPersistence') : undefined));
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: PREFIX,
    auth: 'required',
    async handler(req, res, peer) {
      let stage = '身份校验';
      try {
        // Older WebServer versions did not pass the admitted peer to handlers.
        if (peer === undefined) {
          const admission = ctx.connection.admit(req);
          if (admission.rejection) return send(res, admission.rejection, { error: '请先登录本机 DSH。' });
          peer = admission.peer;
        }
        if (!peer || peer.signal?.aborted) return send(res, 401, { error: '请重新登录本机 DSH。' });
        if (peer.principal?.kind !== 'owner') {
          return send(res, 403, { error: '此面板仅供本机 DSH 所有者访问。' });
        }
        if (disposed) return send(res, 503, { error: '插件已停用。' });
        stage = '面板初始化';
        const url = new URL(req.url, 'http://dsh.local');
        const action = url.pathname.slice(PREFIX.length + 1);
        stage = action === 'config' ? (req.method === 'GET' ? '读取本地凭据状态' : '更新本地凭据')
          : ['session', 'sessions'].includes(action) ? '读取会话记录'
          : action.startsWith('providers') ? '处理通道配置' : '读取中转站数据';
        if (req.method === 'GET' && action === 'config') {
          const info = await ctx.credentials.describe(CREDENTIAL_REF);
          return send(res, 200, {
            configured: info.configured,
            writable: info.writable,
            baseUrl: BASE_URL,
            readOnly: true,
            credentialRef: CREDENTIAL_REF,
          });
        }
        if (req.method === 'POST' && action === 'config') {
          const value = await readJson(req);
          if (value.action === 'clear') {
            await ctx.credentials.unset(CREDENTIAL_REF);
          } else {
            const token = typeof value.token === 'string' ? value.token.trim() : '';
            if (!TOKEN_PATTERN.test(token)) {
              return send(res, 400, { error: '请输入该站点的 nap_ 面板访问令牌。' });
            }
            await ctx.credentials.set(CREDENTIAL_REF, token);
          }
          api = buildApi();
          const info = await ctx.credentials.describe(CREDENTIAL_REF);
          return send(res, 200, { ok: true, configured: info.configured, writable: info.writable, baseUrl: BASE_URL, readOnly: true, credentialRef: CREDENTIAL_REF });
        }
        if (req.method === 'GET' && action === 'providers') {
          if (req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403, { error: '不允许跨站读取通道导入票据。' });
          importCsrfExpires = Date.now() + 30 * 60_000;
          return send(res, 200, { ...await importer.catalog(), csrfToken: importCsrf });
        }
        if (req.method === 'POST' && ['providers/preview', 'providers/commit'].includes(action)) {
          // Do not compare Origin with backend Host: trusted desktop/reverse proxies
          // can rewrite Host. Owner admission + no-CORS token + non-simple header
          // provide the write boundary instead; explicit cross-site remains denied.
          const supplied = req.headers['x-st-api-import-csrf'];
          const validCsrf = typeof supplied === 'string' && /^[a-f0-9]{64}$/.test(supplied)
            && Date.now() < importCsrfExpires && timingSafeEqual(Buffer.from(supplied), Buffer.from(importCsrf));
          if (!validCsrf || req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403, { error: '导入安全票据无效或已过期，请关闭导入表单后重新打开。' });
          const value = await readJson(req, 16384);
          const result = action === 'providers/preview' ? await importer.preview(value) : await importer.commit(value);
          if (action === 'providers/commit' && result.ok) {
            try {
              const registry = typeof ctx.get === 'function' ? ctx.get('llm') : undefined;
              const registered = typeof registry?.listProviders === 'function' ? registry.listProviders().some((row) => row.id === result.result.providerId) : null;
              result.result.registered = registered;
              result.result.status = registered === true ? 'registered' : 'saved';
              result.message = registered === true ? '配置已保存，DSH 已登记通道；实际模型调用尚未验证。' : '配置已保存；当前尚未确认通道注册，请检查 DSH 模型设置。实际调用尚未验证。';
            } catch { result.result.registered = null; result.result.status = 'saved'; }
          }
          return send(res, result.ok ? 200 : result.status || 400, result);
        }
        if (req.method !== 'GET') return send(res, 405, { error: '此接口只接受读取请求。' });
        const options = {
          days: url.searchParams.has('days') ? Number(url.searchParams.get('days')) : 7,
          force: url.searchParams.get('force') === '1',
        };
        if (action === 'overview') return send(res, 200, await api.getOverview(options));
        if (action === 'balance') return send(res, 200, await api.getBalance({ force: options.force }));
        if (action === 'sessions') {
          const limit = url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : 40;
          if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) return send(res, 400, { error: '会话数量须为 1–100。' });
          return send(res, 200, await sessions.list({ limit, force: options.force }));
        }
        if (action === 'session') {
          const id = (url.searchParams.get('id') ?? '').trim();
          if (!id || id.length > 200 || /[\u0000-\u001f]/.test(id)) return send(res, 400, { error: '会话 id 无效。' });
          return send(res, 200, await buildSessionDetail({ source: sessions, api, id, force: options.force }));
        }
        if (['logs', 'tokens', 'topups'].includes(action)) {
          return send(res, 200, await api.getPage(action, {
            days: options.days,
            force: options.force,
            page: url.searchParams.has('page') ? Number(url.searchParams.get('page')) : 1,
            pageSize: url.searchParams.has('pageSize') ? Number(url.searchParams.get('pageSize')) : 20,
            model: url.searchParams.get('model') ?? '',
            tokenName: url.searchParams.get('tokenName') ?? '',
          }));
        }
        return send(res, 404, { error: '未找到面板接口。' });
      } catch (error) {
        const expected = [400, 413, 415].includes(error?.status);
        return send(res, expected ? error.status : 500, {
          error: expected ? error.message : `本地面板${stage}失败，请重试。`,
        });
      }
    },
  }), 'st-api-panel: authenticated owner routes');
  ctx.effect(() => () => { disposed = true; importer.dispose(); }, 'st-api-panel: lifetime');
}
