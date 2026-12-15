window.__ModuleLoader__.load({
  id: 'dsh-st-api-panel',
  factory: (require) => {
    'use strict';
    const React = require('react');
    const { createElement: h, Fragment, useState, useEffect, useRef, useMemo, useCallback } = React;
    const ROOT = '/dsh-st-api-panel/';
    const TIMEOUT_MS = 90000;
    const DEFAULT_REQUEST_WINDOW = 200;
    let balanceSink = null;
    let sessionOpenRequest = null;
    const sessionOpenListeners = new Set();
    function openSessionDiagnostics(id) {
      if (typeof id !== 'string' || !id.trim()) return false;
      sessionOpenRequest = { id: id.trim(), nonce: (sessionOpenRequest?.nonce || 0) + 1 };
      sessionOpenListeners.forEach((listener) => listener(sessionOpenRequest));
      return true;
    }
    function closeSessionDiagnostics() {
      sessionOpenRequest = null;
      sessionOpenListeners.forEach((listener) => listener(null));
    }
    function sessionIdFromConversation(state) {
      if (!state || typeof state !== 'object') return '';
      const values = [state.sessionId, state.currentSessionId, state.activeSessionId, state.id, state.session?.id, state.current?.sessionId, state.current?.id, state.conversation?.sessionId, state.conversation?.id];
      return values.find((value) => typeof value === 'string' && value.trim() !== '') || '';
    }
    const TABS = [['overview','概览'], ['tokens','模型接入'], ['logs','请求日志'], ['sessions','会话诊断'], ['pricing','模型价格'], ['billing','充值与订阅'], ['status','接口状态'], ['settings','设置']];
    const NAV_ART = {
      overview:'M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z',
      tokens:'M8 3v5m8-5v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v3',
      logs:'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4',sessions:'M2 12h5l3-8 4 16 3-8h5',
      pricing:'M3 3h9l10 10-9 9L3 12zM8 8h.1',billing:'M3 5h18v14H3zM3 10h18M7 15h4',
      status:'M3 4h18v6H3zM3 14h18v6H3zM7 7h1M7 17h1',settings:'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z'
    };
    const RESULT_NAMES = { site_status: '站点状态', profile: '账户', models: '站点模型标识', pricing: '模型价格', api_token_metadata: '密钥元数据', usage_stats: '用量统计', usage_logs: '请求日志', usage_series: '用量时间序列', subscription: '订阅', topups: '充值记录', pat_scopes: '个人访问令牌权限' };
    const CSS = `
.st-api-root{--st-bg:var(--dsw-alias-bg-base,#fff);--st-card:var(--dsw-alias-bg-layer-1,#f8f9fb);--st-layer:var(--dsw-alias-bg-layer-2,#f1f3f7);--st-text:var(--dsw-alias-label-primary,#20242d);--st-muted:var(--dsw-alias-label-secondary,#707784);--st-border:var(--dsw-alias-border-l1,#e2e5eb);--st-accent:var(--dsw-alias-brand-primary,#4e6ef2);--st-error:var(--dsw-alias-state-error-primary,#c53c42);--st-success:var(--dsw-alias-state-success-primary,#278154);--st-warn:var(--dsw-alias-state-warning-primary,#b7791f);box-sizing:border-box;min-width:0;width:100%;height:100%;overflow:auto;background:var(--st-bg);color:var(--st-text);font:inherit;font-size:14px;line-height:1.5;container-type:inline-size}
.st-api-wrap{max-width:1440px;margin:0 auto;padding:26px 28px 40px;box-sizing:border-box;min-width:0}.st-api-config-wrap{padding:16px 0;height:auto;max-height:none}.st-api-config-wrap .st-api-wrap{padding:0}
.st-api-header{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;flex-wrap:wrap;margin-bottom:22px}.st-api-heading{margin:0;display:flex;align-items:center;gap:10px;font-size:24px;font-weight:650;letter-spacing:-.5px}.st-api-subtitle{margin:6px 0 0;color:var(--st-muted);font-size:13px;overflow-wrap:anywhere}.st-api-actions,.st-api-inline,.st-api-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.st-api-toolbar{margin:0 0 16px;justify-content:space-between}.st-api-filters{display:flex;align-items:end;gap:10px;flex-wrap:wrap;min-width:0}.st-api-controls{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.st-api-field{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--st-muted);min-width:0}.st-api-field-grow{flex:1;min-width:160px}.st-api-control{font:inherit;color:var(--st-text);background:var(--st-bg);border:1px solid var(--st-border);border-radius:8px;padding:8px 10px;min-height:36px;box-sizing:border-box;max-width:100%}.st-api-input{width:100%;min-width:0}.st-api-select{max-width:280px}.st-api-button{font:inherit;color:var(--st-text);background:var(--st-bg);border:1px solid var(--st-border);border-radius:8px;padding:7px 12px;min-height:36px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap}.st-api-button:hover{background:var(--st-layer)}.st-api-button-primary{background:var(--st-accent);border-color:var(--st-accent);color:#fff}.st-api-button-primary:hover{filter:brightness(.95);background:var(--st-accent)}.st-api-button-danger{color:var(--st-error)}.st-api-button:disabled{opacity:.5;cursor:default}.st-api-button:focus-visible,.st-api-control:focus-visible,.st-api-tab:focus-visible,.st-api-sidebar:focus-visible,.st-api-detail summary:focus-visible{outline:2px solid var(--st-accent,var(--dsw-alias-brand-primary,#4e6ef2));outline-offset:3px}.st-api-check{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--st-muted);cursor:pointer;white-space:nowrap}.st-api-check input{accent-color:var(--st-accent)}

.st-api-header{align-items:center;gap:12px;margin-bottom:20px}.st-api-heading{font-size:19px}.st-api-header .st-api-actions{gap:8px;font-size:12px}.st-api-header .st-api-button{min-height:30px;padding:4px 10px}.st-api-account{font-size:12px;font-weight:400;letter-spacing:normal;color:var(--st-muted);overflow-wrap:anywhere}
.st-api-layout{display:grid;grid-template-columns:158px minmax(0,1fr);gap:28px;align-items:start}.st-api-layout>div{min-width:0}.st-api-tabs{display:flex;flex-direction:column;gap:4px;position:sticky;top:16px}.st-api-tab{display:flex;gap:10px;align-items:center;text-align:left;font:inherit;font-size:13px;border:0;background:transparent;color:var(--st-muted);border-radius:9px;padding:10px 12px;cursor:pointer;white-space:nowrap}.st-api-tab svg{width:17px;height:17px;flex:none}.st-api-tab:nth-child(-n+2){color:var(--st-text);font-size:15px;font-weight:600;background:var(--st-card);padding-block:14px}.st-api-tab:nth-child(3),.st-api-tab:nth-child(7){margin-top:18px}.st-api-tab:hover{background:var(--st-layer);color:var(--st-text)}.st-api-tab[aria-selected=true]{background:color-mix(in srgb,var(--st-accent) 12%,var(--st-bg));color:var(--st-accent);font-weight:650}.st-api-tab[data-issue=true]::after{content:'';height:6px;width:6px;border-radius:50%;background:var(--st-warn)}
.st-api-pagebar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin:0 0 18px}.st-api-pagebar h2{font-size:21px;margin:0}.st-api-pagebar select{font-size:13px;min-height:32px;padding:5px 10px}.st-api-layout .st-api-card{background:var(--st-bg);border-radius:15px;padding:20px}.st-api-layout .st-api-card-title{margin-bottom:14px}.st-api-layout .st-api-card>.st-api-table-wrap:only-child{margin:0}
.st-api-strip{display:grid;grid-template-columns:1.25fr repeat(2,minmax(0,1fr)) auto;align-items:center;gap:18px;background:linear-gradient(105deg,color-mix(in srgb,var(--st-accent) 9%,var(--st-bg)),var(--st-card));border-radius:16px;padding:22px 24px;margin-bottom:18px;font-variant-numeric:tabular-nums}.st-api-strip span,.st-api-rank small{color:var(--st-muted);font-size:12px}.st-api-strip strong{display:block;font-size:clamp(20px,2.5cqi,28px);letter-spacing:-.5px;overflow-wrap:anywhere}.st-api-strip>div:first-child strong{font-size:clamp(26px,3.3cqi,38px);color:var(--st-accent)}.st-api-strip button{justify-self:end}
.st-api-dashboard{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(275px,1fr);gap:16px}.st-api-dashboard .st-api-chart{margin-top:0}.st-api-dashboard .st-api-chart svg{max-height:288px}.st-api-rank{list-style:none;display:grid;gap:16px;padding:0 5px 0 0;margin:0;max-height:298px;overflow:auto}.st-api-rank li{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 10px;font-size:13px;min-width:0}.st-api-rank span{overflow-wrap:anywhere}.st-api-rank b{font-variant-numeric:tabular-nums}.st-api-rank i,.st-api-rank small{grid-column:1/-1}.st-api-rank i{height:5px;border-radius:6px;background:var(--st-layer)}.st-api-rank em{display:block;height:100%;background:var(--st-accent);border-radius:6px}.st-api-facts{display:flex;flex-wrap:wrap;gap:16px 32px;align-items:center;color:var(--st-muted);font-size:12px;padding:6px 0}.st-api-facts b{color:var(--st-text);font-size:14px;font-weight:550;margin-left:8px}.st-api-facts .st-api-button{margin-left:auto}.st-api-layout .st-api-form{max-width:560px}
@container (max-width:1080px){.st-api-layout{grid-template-columns:134px minmax(0,1fr);gap:18px}.st-api-dashboard{grid-template-columns:1fr;gap:0}.st-api-strip{grid-template-columns:1.2fr 1fr;gap:14px}}
@container (max-width:840px){.st-api-layout{display:block}.st-api-tabs{position:static;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));margin-bottom:18px}.st-api-tabs .st-api-tab{justify-content:center;margin:0;padding:8px 2px}.st-api-tabs .st-api-tab:nth-child(-n+2){grid-column:span 3;padding:12px}.st-api-tab:nth-child(n+3) svg{display:none}}
@container (max-width:590px){.st-api-tabs{grid-template-columns:repeat(6,minmax(0,1fr))}.st-api-tab:nth-child(n+3){grid-column:span 2}.st-api-header .st-api-actions{width:100%}.st-api-header .st-api-actions .st-api-button:last-child{margin-left:auto}.st-api-layout .st-api-card{padding:14px}.st-api-strip{padding:16px;grid-template-columns:repeat(2,minmax(0,1fr))}.st-api-strip>div:first-child{grid-column:1/-1}.st-api-strip button{grid-column:1/-1;width:100%}.st-api-facts .st-api-button{margin:0}.st-api-header{margin-bottom:14px}}
.st-api-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:14px;margin-bottom:20px}.st-api-metric,.st-api-card{background:var(--st-card);border:1px solid var(--st-border);border-radius:12px;min-width:0}.st-api-metric{padding:18px}.st-api-metric-label{font-size:12px;color:var(--st-muted);margin:0 0 9px}.st-api-metric-value{font-size:25px;line-height:1.3;letter-spacing:-.5px;font-weight:650;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.st-api-metric-note{font-size:11px;color:var(--st-muted);margin-top:9px}.st-api-card{padding:20px;margin-bottom:18px}.st-api-card-title{font-size:15px;font-weight:600;margin:0 0 5px}.st-api-note{font-size:12px;color:var(--st-muted);margin:4px 0 14px;overflow-wrap:anywhere}.st-api-note-last{margin-bottom:0}.st-api-badge{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--st-border);border-radius:20px;padding:2px 8px;font-size:11px;font-weight:500;white-space:nowrap;color:var(--st-muted)}.st-api-badge-good{color:var(--st-success)}.st-api-badge-error{color:var(--st-error)}.st-api-dot{width:6px;height:6px;border-radius:50%;background:currentColor}.st-api-alert{border:1px solid var(--st-border);border-left:3px solid var(--st-accent);border-radius:8px;padding:12px 14px;margin:0 0 16px;background:var(--st-card);font-size:13px;overflow-wrap:anywhere}.st-api-alert-error{border-left-color:var(--st-error)}.st-api-alert .st-api-button{margin-left:10px;min-height:28px;padding:2px 8px}.st-api-empty{padding:38px 16px;text-align:center;color:var(--st-muted)}.st-api-empty-title{color:var(--st-text);font-size:15px;margin:0 0 6px;font-weight:600}.st-api-empty p{margin:6px auto;max-width:600px}.st-api-empty .st-api-button{margin-top:10px}
.st-api-table-wrap{width:100%;overflow:auto;scrollbar-width:thin}.st-api-table{border-collapse:collapse;width:100%;font-size:12px;min-width:600px;text-align:left}.st-api-table th{font-weight:500;color:var(--st-muted);white-space:nowrap;background:var(--st-card)}.st-api-table th,.st-api-table td{padding:11px 12px;border-bottom:1px solid var(--st-border);vertical-align:top}.st-api-table th:first-child,.st-api-table td:first-child{padding-left:0}.st-api-table th:last-child,.st-api-table td:last-child{padding-right:0}.st-api-table tbody tr:last-child td{border-bottom:0}.st-api-numeric{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.st-api-model{min-width:150px;max-width:330px;overflow-wrap:anywhere;font-weight:500}.st-api-muted{color:var(--st-muted);font-weight:400}.st-api-small{font-size:11px}.st-api-nowrap{white-space:nowrap}.st-api-group{max-width:230px;overflow-wrap:anywhere}.st-api-code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0 0;background:var(--st-layer);border-radius:6px;padding:10px;max-height:340px;overflow:auto}.st-api-detail{max-width:460px;min-width:80px}.st-api-detail summary{cursor:pointer;color:var(--st-accent);font-size:12px}.st-api-detail-body{padding-top:8px;min-width:220px}.st-api-kv{display:grid;grid-template-columns:minmax(100px,auto) minmax(0,1fr);gap:7px 14px;font-size:12px;margin:10px 0}.st-api-kv dt{color:var(--st-muted)}.st-api-kv dd{margin:0;overflow-wrap:anywhere}.st-api-pagination{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:15px;color:var(--st-muted);font-size:12px}.st-api-pagination .st-api-control{min-height:30px;padding:4px 8px}.st-api-pagination .st-api-button{min-height:30px;padding:4px 10px}.st-api-chart{margin:16px 0 0}.st-api-chart svg{display:block;width:100%;height:auto;min-height:190px;max-height:310px;overflow:visible}.st-api-chart text{font-family:inherit;font-size:11px;fill:var(--st-muted)}.st-api-chart-grid{stroke:var(--st-border);stroke-width:1}.st-api-chart-line{stroke:var(--st-accent);stroke-width:2.5;fill:none;stroke-linejoin:round;stroke-linecap:round}.st-api-chart-point{fill:var(--st-card);stroke:var(--st-accent);stroke-width:2}.st-api-chart-caption{font-size:11px;color:var(--st-muted);margin-top:8px}.st-api-form{max-width:660px}.st-api-form .st-api-field{margin-bottom:14px}.st-api-form-message{margin:12px 0;font-size:12px;color:var(--st-success)}.st-api-form-error{color:var(--st-error)}.st-api-footer-note{font-size:11px;color:var(--st-muted);margin:18px 0 0}.st-api-heading-icon{width:24px;height:24px;flex:none;color:var(--st-accent)}
.st-api-input-diagnostic{font:inherit;display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;height:28px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2,#d7dce5);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,#707784);font-size:12px;cursor:pointer;white-space:nowrap}.st-api-input-diagnostic:hover{background:var(--dsw-alias-bg-layer-2,#f1f3f7);color:var(--dsw-alias-label-primary,#20242d)}.st-api-input-diagnostic:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4e6ef2);outline-offset:2px}.st-api-input-diagnostic:disabled{opacity:.55;cursor:not-allowed}.st-api-input-diagnostic-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-border-l2,#b8bec9);flex-shrink:0}.st-api-input-diagnostic[aria-expanded=true] .st-api-input-diagnostic-dot{background:var(--dsw-alias-brand-primary,#4e6ef2)}
.st-api-sidebar{font:inherit;display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:0 0 auto;box-sizing:border-box;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#707784);cursor:pointer;width:32px;height:32px;min-width:32px;padding:6px;line-height:1}.st-api-sidebar:hover{background:var(--dsw-specific-sidebar-nav-item-hover,var(--dsw-alias-bg-layer-2,#f1f3f7));color:var(--dsw-alias-label-primary,#20242d)}.st-api-sidebar-wide{width:auto;max-width:110px;padding:6px 8px}.st-api-sidebar-icon{width:18px;height:18px;flex:none}.st-api-sidebar-label{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.st-api-diagnostic-overlay{position:absolute;left:0;right:0;bottom:calc(100% + 8px);margin:0 auto;width:100%;max-width:min(900px,calc(100vw - 32px));height:auto;max-height:min(76vh,760px);min-width:0;display:flex;flex-direction:column;overflow:hidden;z-index:45;background:var(--dsw-alias-bg-overlay,var(--st-bg));color:var(--st-text);border:1px solid var(--dsw-alias-border-l2,var(--st-border));border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.2);padding:14px;box-sizing:border-box}.st-api-diagnostic-overlay .st-api-grid{grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}.st-api-diagnostic-overlay .st-api-metric{padding:10px}.st-api-diagnostic-overlay .st-api-metric-value{font-size:18px}.st-api-diagnostic-overlay .st-api-card{padding:14px}.st-api-diagnostic-overlay .st-api-split{grid-template-columns:minmax(0,1fr) minmax(250px,320px);gap:12px}.st-api-diagnostic-overlay .st-api-chart>svg{min-height:190px;max-height:340px}.st-api-diagnostic-head{display:flex;flex:0 0 auto;align-items:center;justify-content:space-between;gap:12px;padding-bottom:10px;border-bottom:1px solid var(--st-border);background:var(--dsw-alias-bg-overlay,var(--st-bg))}.st-api-diagnostic-body{min-height:0;flex:1 1 auto;overflow:auto;overscroll-behavior:contain;padding-top:10px;scrollbar-gutter:stable}.st-api-diagnostic-title{font-size:14px;font-weight:650;margin:0}.st-api-diagnostic-close{font:inherit;border:0;border-radius:7px;background:transparent;color:var(--st-muted);padding:5px 9px;cursor:pointer}.st-api-diagnostic-close:hover{background:var(--st-layer);color:var(--st-text)}
@container (max-width:760px){.st-api-diagnostic-overlay{width:100%;max-height:75vh;padding:10px}.st-api-diagnostic-overlay .st-api-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.st-api-diagnostic-overlay .st-api-split{grid-template-columns:1fr}}
.st-api-sidebar-balance{width:auto;max-width:120px;gap:5px;padding:6px 8px}.st-api-sidebar-money{font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--dsw-alias-label-primary,#20242d)}.st-api-sidebar-low .st-api-sidebar-money,.st-api-sidebar-low .st-api-sidebar-icon{color:var(--dsw-alias-state-error-primary,#c53c42)}
.st-api-badge-warn{color:var(--st-warn)}.st-api-sessions{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}.st-api-session{font:inherit;color:inherit;text-align:left;width:100%;display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding:13px 15px;border:1px solid var(--st-border);border-radius:10px;background:var(--st-bg);cursor:pointer}.st-api-session:hover{background:var(--st-layer)}.st-api-session:focus-visible,.st-api-finding-button:focus-visible,.st-api-seg button:focus-visible,.st-api-tl-hit:focus-visible{outline:2px solid var(--st-accent);outline-offset:2px}.st-api-session-main{display:flex;flex-direction:column;gap:3px;min-width:0}.st-api-session-title{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.st-api-session-meta{font-size:12px;color:var(--st-muted);overflow-wrap:anywhere}.st-api-session-headline{font-size:12px;color:var(--st-warn)}.st-api-session-headline.is-high{color:var(--st-error)}
.st-api-findings{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}.st-api-finding-button{font:inherit;color:inherit;text-align:left;width:100%;display:flex;flex-direction:column;gap:6px;padding:12px 14px;border:1px solid var(--st-border);border-radius:10px;background:var(--st-bg);cursor:pointer}.st-api-finding-button:hover{background:var(--st-layer)}.st-api-finding.is-active .st-api-finding-button{border-color:var(--st-accent);box-shadow:inset 3px 0 0 var(--st-accent)}.st-api-finding-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.st-api-finding-line{font-size:12px;color:var(--st-text);display:flex;gap:8px;line-height:1.55}.st-api-finding-label{flex:none;color:var(--st-muted);min-width:28px}.st-api-expected{margin-top:12px}.st-api-expected summary{cursor:pointer;font-size:12px;color:var(--st-muted)}.st-api-expected .st-api-findings{margin-top:8px}
.st-api-seg{display:inline-flex;border:1px solid var(--st-border);border-radius:8px;overflow:hidden}.st-api-seg button{font:inherit;font-size:12px;border:0;background:var(--st-bg);color:var(--st-muted);padding:6px 11px;cursor:pointer}.st-api-seg button+button{border-left:1px solid var(--st-border)}.st-api-seg button[aria-pressed=true]{background:var(--st-layer);color:var(--st-text);font-weight:600}
.st-api-tl>svg{display:block;width:100%;height:auto;min-height:200px;max-height:320px;overflow:visible}.st-api-tl text{font-family:inherit;font-size:11px;fill:var(--st-muted)}.st-api-tl-cached{fill:var(--st-accent);opacity:.32}.st-api-tl-fresh{fill:var(--st-accent)}.st-api-tl-bar{fill:var(--st-accent)}.st-api-tl-bar-bad{fill:var(--st-error)}.st-api-tl-none{fill:var(--st-border)}.st-api-tl-rate{fill:none;stroke:var(--st-success);stroke-width:1.8;stroke-linejoin:round}.st-api-tl-focus{fill:var(--st-layer)}.st-api-tl-flag{fill:var(--st-error)}.st-api-tl-hit{fill:transparent;cursor:pointer}.st-api-tl-event{cursor:pointer}.st-api-tl-event:focus-visible{outline:2px solid var(--st-accent,#4e6ef2)}.st-api-legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:11px;color:var(--st-muted);margin-top:8px}.st-api-legend span{display:inline-flex;align-items:center;gap:5px}.st-api-swatch{width:10px;height:10px;border-radius:2px;display:inline-block}
.st-api-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,360px);gap:18px;align-items:start}.st-api-split>*{min-width:0}
@container (max-width:900px){.st-api-split{grid-template-columns:1fr}}
@container (max-width:1050px){.st-api-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.st-api-metric-value{font-size:23px}}
@container (max-width:650px){.st-api-wrap{padding:18px 14px 28px}.st-api-header{gap:14px;margin-bottom:16px}.st-api-heading{font-size:21px}.st-api-actions{gap:8px;width:100%}.st-api-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.st-api-metric{padding:14px}.st-api-metric-value{font-size:21px}.st-api-card{padding:15px}.st-api-tab{padding:10px 12px}.st-api-kv{grid-template-columns:1fr;gap:3px}.st-api-kv dd{margin-bottom:6px}.st-api-config-wrap .st-api-wrap{padding:0}.st-api-check{white-space:normal}.st-api-chart svg{min-height:150px}}

.st-api-legend .st-api-event-key{display:inline-block;width:14px;height:14px;min-height:14px;max-height:14px;flex:none;overflow:visible}.st-api-event-list{margin-top:12px;font-size:12px}.st-api-event-list summary{cursor:pointer;color:var(--st-muted)}.st-api-event-list ul{list-style:none;padding:0;max-height:160px;overflow:auto}.st-api-event-list button{font:inherit;text-align:left;background:transparent;color:var(--st-text);border:0;padding:5px 0;cursor:pointer}.st-api-range{margin:8px 0 12px}.st-api-range-track{position:relative;height:34px;margin:0 10px}.st-api-range-rail,.st-api-range-selected{position:absolute;height:5px;top:15px;left:0;right:0;border-radius:4px;background:var(--st-border,#d7dce5)}.st-api-range-selected{background:var(--st-accent,#4e6ef2);opacity:.65}.st-api-range-input{appearance:none;-webkit-appearance:none;position:absolute;left:0;top:0;width:100%;height:34px;background:transparent;pointer-events:none;margin:0;border:0;padding:0}.st-api-range-input::-webkit-slider-runnable-track{height:5px;background:transparent}.st-api-range-input::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:18px;height:24px;margin-top:-10px;background:var(--st-bg,#fff);border:2px solid var(--st-accent,#4e6ef2);border-radius:5px;pointer-events:auto;cursor:ew-resize;box-shadow:0 1px 3px #0002}.st-api-range-input::-moz-range-track{height:5px;background:transparent}.st-api-range-input::-moz-range-thumb{width:14px;height:20px;background:var(--st-bg,#fff);border:2px solid var(--st-accent,#4e6ef2);border-radius:5px;pointer-events:auto;cursor:ew-resize}.st-api-range-input:focus-visible{outline:none}.st-api-range-input:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 3px var(--st-bg,#fff),0 0 0 5px var(--st-accent,#4e6ef2)}.st-api-range-input:disabled::-webkit-slider-thumb{opacity:.5;cursor:default}.st-api-range-caption{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:12px;color:var(--st-muted)}.st-api-range-caption .st-api-button{font-size:11px;min-height:26px;padding:2px 8px}
.st-api-access-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));list-style:none;padding:0;margin:0;gap:12px}
.st-api-access-item,.st-api-access-editor,.st-api-access-preview{min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:12px;overflow-wrap:anywhere}
.st-api-access-item{padding:15px;border:1px solid var(--st-border);border-radius:12px;background:var(--st-bg);grid-template-rows:auto 1fr auto;font-size:13px}
.st-api-access-bar{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:8px;min-width:0}
.st-api-access-bar h2,.st-api-access-bar h3{margin:0;min-width:0;font-size:15px;font-weight:600;line-height:1.45;color:var(--st-text)}
.st-api-access-bar h2{font-size:17px;scroll-margin-block:20px}
.st-api-access-bar h2:focus-visible,.st-api-access-config summary:focus-visible{outline:2px solid var(--st-accent);outline-offset:3px}
.st-api-access-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0;gap:12px 8px;align-content:start;font-variant-numeric:tabular-nums}
.st-api-access-facts dt,.st-api-access-hint{font-size:12px;line-height:1.5;color:var(--st-muted)}
.st-api-access-facts dd{margin:2px 0 0;font-size:12px;line-height:1.5;color:var(--st-text)}
.st-api-access-facts div:nth-child(-n+2) dd{font-size:15px;font-weight:600}
.st-api-access-item>.st-api-access-bar:last-child{border-top:1px solid var(--st-border);padding-top:10px;font-size:12px}
.st-api-access-config{padding:12px;border:1px solid var(--st-border);border-radius:10px;background:var(--st-bg)}
.st-api-access-config summary{font-size:13px;cursor:pointer;color:var(--st-accent);font-weight:600}
.st-api-access-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin-top:12px}
.st-api-access-config .st-api-field,.st-api-access-editor .st-api-control{min-width:0;width:100%;box-sizing:border-box}
.st-api-access-config .st-api-check{white-space:normal;line-height:1.6}
.st-api-access-config [role=alert]{color:var(--st-error)}
.st-api-access-config form>.st-api-access-bar{margin-top:10px}
.st-api-access-summary{padding:10px 12px;background:var(--st-layer);border-radius:8px;line-height:1.65;font-size:13px}
.st-api-capabilities{display:grid;gap:12px;min-width:0;border:1px solid var(--st-border);border-radius:10px;margin:0;padding:12px 16px;font-size:13px}.st-api-capabilities legend,.st-api-capabilities summary{font-size:12px;color:var(--st-muted)}.st-api-capabilities summary{cursor:pointer}.st-api-capabilities input{accent-color:var(--st-accent)}.st-api-capabilities [role=alert]{color:var(--st-error)}.st-api-efforts{display:grid;grid-template-columns:100px minmax(0,1fr);align-items:center;gap:6px;margin-top:10px}.st-api-efforts input:disabled{opacity:.45}.st-api-toggle{appearance:none;cursor:pointer;background:var(--st-muted);border-radius:14px;width:36px;height:20px;padding:3px;box-sizing:border-box}.st-api-toggle:checked{background:var(--st-accent)}.st-api-toggle::before{content:'';display:block;width:14px;height:14px;background:var(--st-bg);border-radius:50%}.st-api-toggle:checked::before{transform:translateX(16px)}
.st-api-access-preview .st-api-toolbar{margin:0}
.st-api-access-preview .st-api-toolbar .st-api-control{flex:1 1 170px}
.st-api-access-preview .st-api-model-picker{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));max-height:min(32vh,280px);overflow:auto;overscroll-behavior:contain;align-items:start}
.st-api-access-preview .st-api-model-choice{min-width:0;border-radius:6px;white-space:normal;overflow-wrap:anywhere}
.st-api-access-preview .st-api-model-choice:has(input:checked){background:var(--st-layer);color:var(--st-accent);font-weight:600}
.st-api-access-preview .st-api-access-bar [role=status]{font-size:13px;font-variant-numeric:tabular-nums}

.st-api-model-picker{max-height:280px;overflow:auto;border:1px solid var(--st-border);border-radius:8px;padding:6px;background:var(--st-bg)}.st-api-model-choice{display:flex;align-items:center;gap:9px;padding:7px 8px;font-size:12px;cursor:pointer;overflow-wrap:anywhere}.st-api-model-choice:hover{background:var(--st-layer)}.st-api-model-choice input{flex:none;accent-color:var(--st-accent)}.st-api-model-choice span{min-width:0}
@media (prefers-reduced-motion:reduce){.st-api-root{scroll-behavior:auto}}
`;

    const finite = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
    const number = (v, digits = 0) => finite(v) ? Number(v).toLocaleString('zh-CN', { maximumFractionDigits: digits }) : '—';
    const valueText = (v) => v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    const dataOf = (overview, key) => overview && overview.results && overview.results[key] && overview.results[key].ok ? overview.results[key].data : null;
    const itemsOf = (data) => Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : [];
    function asDate(value) {
      if (value === null || value === undefined || value === '') return null;
      const date = new Date(finite(value) ? Number(value) * (Math.abs(Number(value)) < 1e12 ? 1000 : 1) : value);
      return Number.isNaN(date.getTime()) ? null : date;
    }
    function dateTime(value) {
      if (finite(value) && Number(value) <= 0) return '—';
      const date = asDate(value);
      return date ? date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '—';
    }
    function dayKey(value) {
      const date = asDate(value);
      if (!date) return null;
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    }
    function money(value, currency, digits = 4) {
      if (!finite(value)) return '—';
      const unit = currency === 'CNY' || currency === 'RMB' || currency === '¥' ? '¥' : currency === 'USD' || currency === '$' ? '$' : '';
      return unit + number(value, digits) + (unit ? '' : ' ' + (currency || '站点单位'));
    }
    function quotaMoney(value, summary) {
      return finite(value) && summary && finite(summary.quotaPerUnit) && Number(summary.quotaPerUnit) > 0
        ? money(Number(value) / Number(summary.quotaPerUnit), summary.currency)
        : finite(value) ? number(value) + ' quota（未换算）' : '—';
    }
    function parseOther(raw) {
      if (raw && typeof raw === 'object') return raw;
      try { const parsed = JSON.parse(raw || '{}'); return parsed && typeof parsed === 'object' ? parsed : { value: parsed }; }
      catch (_) { return { raw: String(raw || '') }; }
    }
    function safeMessage(value) {
      return String(value || '').replace(/\bBearer\s+\S+/gi, 'Bearer [已隐藏]').replace(/\bsk-[A-Za-z0-9_-]+/g, '[已隐藏]').slice(0, 1200);
    }
    function safeDetails(value, depth = 0) {
      if (depth > 8) return '[层级过深]';
      if (Array.isArray(value)) return value.map((v) => safeDetails(v, depth + 1));
      if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, /^(key|token|access_token|api_key|authorization|password|secret|refresh_token)$/i.test(key) ? '[已隐藏]' : safeDetails(v, depth + 1)]));
      return typeof value === 'string' ? safeMessage(value) : value;
    }
    function billingDetails(raw) {
      const other = { ...parseOther(raw) };
      if (typeof other.expr_b64 === 'string') {
        try { other.billing_expression_decoded = atob(other.expr_b64); } catch (_) { other.billing_expression_decoded = '表达式编码无法解析'; }
      }
      return safeDetails(other);
    }
    function resultMessage(result, label) {
      if (!result) return label + '尚未获取';
      if (Number(result.status) === 403 && (result.code === 'AUTH_SESSION_REQUIRED' || label === '个人访问令牌权限')) return '此接口需要站点浏览器登录会话，账户令牌仍可用于其他已成功接口。';
      return safeMessage(result.message) || (Number(result.status) === 401 ? '此接口未获授权，请检查本地凭据。' : '此接口暂不可用，请稍后重试。');
    }
    function aggregateDays(rows, period) {
      const totals = new Map();
      const start = period && asDate(period.start);
      const end = period && asDate(period.end);
      if (start && end && end >= start && end - start <= 40 * 86400000) {
        const first = dayKey(start);
        const last = dayKey(end);
        for (let t = Date.parse(first + 'T00:00:00+08:00'), stop = Date.parse(last + 'T00:00:00+08:00'); t <= stop; t += 86400000) totals.set(dayKey(t), 0);
      }
      rows.forEach((row) => { const key = dayKey(row.created_at); if (key && finite(row.quota)) totals.set(key, (totals.get(key) || 0) + Number(row.quota)); });
      return Array.from(totals, ([day, quota]) => ({ day, quota })).sort((a, b) => a.day.localeCompare(b.day));
    }
    function modelRanking(rows) {
      const groups = new Map();
      rows.forEach((row) => {
        const model = row.model_name || '未标注模型';
        const item = groups.get(model) || { model, quota: 0, count: 0, tokens: 0 };
        item.quota += finite(row.quota) ? Number(row.quota) : 0;
        item.count += finite(row.count) ? Number(row.count) : 0;
        item.tokens += finite(row.token_used) ? Number(row.token_used) : 0;
        groups.set(model, item);
      });
      return Array.from(groups.values()).sort((a, b) => b.quota - a.quota).slice(0, 10);
    }

    async function requestJson(path, options, signal) {
      const response = await fetch(ROOT + path, { ...options, credentials: 'same-origin', cache: 'no-store', signal });
      let body;
      try { body = await response.json(); } catch (_) { throw new Error('接口未返回有效 JSON（HTTP ' + response.status + '）。'); }
      if (!response.ok) throw new Error('HTTP ' + response.status + ' · ' + safeMessage(body && (body.message || body.error) || '请求失败'));
      return body;
    }
    function useChannel() {
      const pending = useRef({ sequence: 0, controller: null, disposed: false });
      const [state, setState] = useState({ busy: false, data: null, dataTag: null, error: null });
      useEffect(() => {
        pending.current.disposed = false;
        return () => { pending.current.disposed = true; pending.current.sequence += 1; if (pending.current.controller) pending.current.controller.abort(); };
      }, []);
      const cancel = useCallback(() => {
        pending.current.sequence += 1;
        if (pending.current.controller) pending.current.controller.abort();
        if (!pending.current.disposed) setState((old) => ({ ...old, busy: false }));
      }, []);
      const run = useCallback(async (path, options = {}, tag = path) => {
        const current = pending.current;
        const sequence = ++current.sequence;
        if (current.controller) current.controller.abort();
        const controller = new AbortController();
        current.controller = controller;
        let timedOut = false;
        const timer = setTimeout(() => { timedOut = true; controller.abort(); }, TIMEOUT_MS);
        if (!current.disposed) setState((old) => ({ ...old, busy: true, error: null }));
        try {
          const data = await requestJson(path, options, controller.signal);
          if (current.disposed || sequence !== current.sequence) return null;
          setState({ busy: false, data, dataTag: tag, error: null });
          return data;
        } catch (error) {
          if (current.disposed || sequence !== current.sequence) return null;
          const message = timedOut ? '请求超过 90 秒，请稍后手动刷新。' : error && error.name === 'AbortError' ? null : safeMessage(error && error.message || '网络请求失败，请检查连接。');
          setState((old) => ({ ...old, busy: false, error: message }));
          return null;
        } finally { clearTimeout(timer); }
      }, []);
      return { state, run, cancel };
    }
    function usePanelVisibility(rootRef) {
      const [visible, setVisible] = useState(true);
      useEffect(() => {
        let inViewport = true;
        const update = () => setVisible(inViewport && document.visibilityState !== 'hidden');
        const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => { inViewport = entries.some((entry) => entry.isIntersecting); update(); }) : null;
        if (observer && rootRef.current) observer.observe(rootRef.current);
        document.addEventListener('visibilitychange', update);
        update();
        return () => { document.removeEventListener('visibilitychange', update); if (observer) observer.disconnect(); };
      }, []);
      return visible;
    }
    function Icon({ sidebar = false }) {
      return h('svg', { className: sidebar ? 'st-api-sidebar-icon' : 'st-api-heading-icon', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M4 5.5A1.5 1.5 0 0 1 5.5 4H18v4M4 5.5V18a2 2 0 0 0 2 2h14V8H6a2 2 0 0 1-2-2.5Z' }),
        h('path', { d: 'M16 12h4v4h-4a2 2 0 0 1 0-4ZM7 16v-3m3 3v-5m3 5v-2' }));
    }
    function Badge({ children, good, error, warn }) { return h('span', { className: 'st-api-badge' + (good ? ' st-api-badge-good' : error ? ' st-api-badge-error' : warn ? ' st-api-badge-warn' : '') }, h('span', { className: 'st-api-dot' }), children); }
    function Button({ children, primary, danger, ...props }) { return h('button', { type: 'button', ...props, className: 'st-api-button' + (primary ? ' st-api-button-primary' : '') + (danger ? ' st-api-button-danger' : '') }, children); }
    function Empty({ title, children, action }) { return h('div', { className: 'st-api-empty' }, h('p', { className: 'st-api-empty-title' }, title), children ? h('p', null, children) : null, action); }
    function Alert({ children, error = false }) { return h('div', { className: 'st-api-alert' + (error ? ' st-api-alert-error' : ''), role: error ? 'alert' : 'status' }, children); }
    function Card({ title, note, children }) { return h('section', { className: 'st-api-card' }, title ? h('h2', { className: 'st-api-card-title' }, title) : null, note ? h('p', { className: 'st-api-note' }, note) : null, children); }
    function Table({ headers, rows, empty = '暂无记录' }) {
      return rows.length ? h('div', { className: 'st-api-table-wrap', tabIndex: 0, 'aria-label': '可横向滚动的数据表' }, h('table', { className: 'st-api-table' },
        h('thead', null, h('tr', null, headers.map((head, i) => h('th', { key: i, scope: 'col', className: typeof head === 'object' && head.numeric ? 'st-api-numeric' : undefined }, typeof head === 'object' ? head.label : head)))),
        h('tbody', null, rows.map((cells, i) => h('tr', { key: i }, cells.map((cell, j) => h('td', { key: j, className: typeof headers[j] === 'object' && headers[j].numeric ? 'st-api-numeric' : undefined }, cell)))))))
        : h(Empty, { title: empty });
    }
    function ResultNotice({ overview, name }) {
      const result = overview && overview.results && overview.results[name];
      return result && !result.ok ? h(Alert, { error: Number(result.status) !== 403 }, RESULT_NAMES[name] + ' · HTTP ' + valueText(result.status) + ' · ' + resultMessage(result, RESULT_NAMES[name])) : null;
    }
    function CostChart({ rows, period, summary }) {
      const points = aggregateDays(rows, period);
      const figureRef = useRef(null);
      const [width, setWidth] = useState(840);
      useEffect(() => {
        if (!figureRef.current || typeof ResizeObserver !== 'function') return undefined;
        const observer = new ResizeObserver((entries) => { const measured = entries[0] && entries[0].contentRect.width; if (measured > 0) setWidth(Math.max(300, Math.min(1300, Math.round(measured)))); });
        observer.observe(figureRef.current);
        return () => observer.disconnect();
      }, [points.length > 0]);
      if (!points.length) return h(Empty, { title: '暂无费用时间序列', children: '待站点返回用量数据后展示每日费用。' });
      const convertible = summary && finite(summary.quotaPerUnit) && Number(summary.quotaPerUnit) > 0;
      const unit = convertible ? (summary.currency || '站点单位') : 'quota（未换算）';
      const values = points.map((point) => convertible ? point.quota / Number(summary.quotaPerUnit) : point.quota);
      const low = Math.min(0, ...values);
      const high = Math.max(0, ...values) || 1;
      const min = low < 0 ? low * 1.1 : 0;
      const max = high * 1.12;
      const right = width - 26;
      const x = (i) => points.length === 1 ? (74 + right) / 2 : 74 + i * (right - 74) / (points.length - 1);
      const y = (value) => 226 - (value - min) / (max - min) * 184;
      const indices = Array.from(new Set((width < 540 ? [0, Math.floor((points.length - 1) / 2), points.length - 1] : [0, Math.floor((points.length - 1) / 4), Math.floor((points.length - 1) / 2), Math.floor((points.length - 1) * 3 / 4), points.length - 1])));
      const ticks = Array.from({ length: 4 }, (_, i) => min + (max - min) * i / 3);
      if (min < 0 && !ticks.includes(0)) ticks.push(0);
      return h('figure', { className: 'st-api-chart', ref: figureRef }, h('svg', { viewBox: '0 0 ' + width + ' 270', role: 'img', 'aria-label': '上海日期每日消耗折线图，单位 ' + unit + '，坐标轴包含零。' },
        h('title', null, '每日消耗（' + unit + '）'), h('text', { x: 5, y: 17 }, unit),
        ticks.map((tick, i) => h('g', { key: 'tick-' + i }, h('line', { className: 'st-api-chart-grid', x1: 74, x2: right, y1: y(tick), y2: y(tick) }), h('text', { x: 64, y: y(tick) + 4, textAnchor: 'end' }, number(tick, Math.abs(max) < 1 ? 4 : 2)))),
        h('path', { className: 'st-api-chart-line', d: values.map((value, i) => (i ? 'L' : 'M') + x(i).toFixed(2) + ',' + y(value).toFixed(2)).join(' ') }),
        points.map((point, i) => h('circle', { key: point.day, className: 'st-api-chart-point', cx: x(i), cy: y(values[i]), r: 3 }, h('title', null, point.day + ' · ' + (convertible ? money(values[i], summary.currency) : number(values[i]) + ' quota')))),
        indices.map((i) => h('text', { key: 'date-' + i, x: x(i), y: 252, textAnchor: 'middle' }, points[i].day.slice(5)))));
    }
    function Overview({ overview, busy, onTab }) {
      if (!overview) return h(Empty, { title: busy ? '正在获取账户概览…' : '暂无概览数据' });
      const summary = overview.summary || {};
      const series = itemsOf(dataOf(overview,'usage_series')).filter(row => finite(row.quota));
      const ranking = modelRanking(series);
      const peak = Math.max(0, ...ranking.map(row => row.quota));
      const metric = (label, value) => h('div', null, h('span', null, label), h('strong', null, value));
      return h(Fragment, null,
        h(ResultNotice, { overview, name: 'profile' }), h(ResultNotice, {overview, name:'usage_stats'}),
        h('section', {className:'st-api-strip'},
          metric('当前余额', money(summary.balance, summary.currency)),
          metric('近 ' + overview.days + ' 天消耗', money(summary.periodCost, summary.currency)),
          metric('日志条数', number(summary.logCount)),
          h(Button, {primary:true, onClick:()=>onTab('tokens')}, '模型接入 →')),
        h(ResultNotice, {overview, name:'usage_series'}),
        h('div', {className:'st-api-dashboard'},
          h(Card, {title:'每日消耗'}, series.length ? h(CostChart, {rows:series,period:overview.period,summary}) : h(Empty,{title:'暂无消耗明细'})),
          h(Card, {title:'模型消耗排行'}, ranking.length ? h('ol',{className:'st-api-rank'}, ranking.map(row=>
            h('li',{key:row.model}, h('span',null,row.model), h('b',null,quotaMoney(row.quota,summary)),
              h('i',{'aria-hidden':true},h('em',{style:{width:(peak ? 100*Math.max(0,row.quota)/peak : 0)+'%'}})),
              h('small',null,number(row.count)+' 次 · '+number(row.tokens)+' tokens')))) : h(Empty,{title:'暂无模型用量'}))),
        h('div',{className:'st-api-facts'},
          h('span',null,'累计消费',h('b',null,money(summary.used,summary.currency))),
          h('span',null,'累计请求',h('b',null,number(summary.requestCount))),
          h('span',null,'可用模型',h('b',null,number(summary.modelsCount))),
          h('span',null,'密钥',h('b',null,number(summary.tokenCount))),
          h(Button,{onClick:()=>onTab('logs')},'查看请求日志')),
        h('div',{className:'st-api-facts'},h('span',null,dateTime(overview.checkedAt)+' 更新 · 上海时间'),
          finite(summary.quotaPerUnit) ? h('span',null,number(summary.quotaPerUnit)+' quota / '+(summary.currency || '单位')) : null));
    }
    function Pricing({ overview }) {
      const [search, setSearch] = useState('');
      const [group, setGroup] = useState('');
      const pricing = dataOf(overview, 'pricing') || {};
      const models = itemsOf(pricing.models || pricing);
      const groups = Array.from(new Set([...Object.keys(pricing.usable_group || {}), ...models.flatMap((row) => Array.isArray(row.enable_groups) ? row.enable_groups : [])])).sort();
      const filtered = useMemo(() => models.filter((row) => (!search || (String(row.model_name || '') + ' ' + String(row.description || '')).toLowerCase().includes(search.toLowerCase())) && (!group || (Array.isArray(row.enable_groups) && row.enable_groups.includes(group)))), [models, search, group]);
      return h(Card, { title: '当前模型价格' },
        h(ResultNotice, { overview, name: 'pricing' }), h('div', { className: 'st-api-toolbar' }, h('div', { className: 'st-api-filters' }, h('label', { className: 'st-api-field' }, '搜索模型', h('input', { className: 'st-api-control', type: 'search', value: search, onChange: (event) => setSearch(event.target.value), placeholder: '模型名称或描述', 'aria-label': '搜索模型' })), h('label', { className: 'st-api-field' }, '分组', h('select', { className: 'st-api-control st-api-select', value: group, onChange: (event) => setGroup(event.target.value) }, h('option', { value: '' }, '全部分组'), groups.map((name) => h('option', { key: name, value: name }, name))))), h('span', { className: 'st-api-muted st-api-small' }, filtered.length + ' / ' + models.length + ' 个模型')),
        group ? h('p', { className: 'st-api-note' }, group + ' · 组倍率 ' + valueText(pricing.group_ratio && pricing.group_ratio[group]) + (pricing.usable_group && pricing.usable_group[group] ? ' · ' + valueText(pricing.usable_group[group]) : '')) : null,
        h(Table, { headers: ['站点模型标识', '计费类型（原始）', '支持分组', { label: 'model_ratio', numeric: true }, { label: 'completion_ratio', numeric: true }, { label: 'model_price（原始）', numeric: true }, '计费详情'], rows: filtered.map((row) => [
          h('div', { className: 'st-api-model' }, row.model_name || '未命名', row.vendor_id != null ? h('div', { className: 'st-api-muted st-api-small' }, 'vendor_id: ' + row.vendor_id) : null),
          h('div', null, valueText(row.billing_mode), h('div', { className: 'st-api-muted st-api-small' }, 'quota_type: ' + valueText(row.quota_type))),
          h('div', { className: 'st-api-group' }, (row.enable_groups || []).join(' / ') || '—'), valueText(row.model_ratio), valueText(row.completion_ratio), valueText(row.model_price),
          h('details', { className: 'st-api-detail' }, h('summary', null, '原始计费字段'), h('div', { className: 'st-api-detail-body' }, row.description ? h('p', { className: 'st-api-note' }, row.description) : null, row.billing_expr ? h('pre', { className: 'st-api-code' }, row.billing_expr) : null, h('pre', { className: 'st-api-code' }, JSON.stringify(safeDetails(Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'description' && key !== 'billing_expr'))), null, 2))))
        ]), empty: search || group ? '未找到匹配模型' : '站点尚未返回模型价格' }));
    }

    function LogRows({ items, summary }) {
      return h(Table, { headers: ['上海时间', '模型 / 密钥', { label: '输入 tokens', numeric: true }, { label: '输出 tokens', numeric: true }, { label: '缓存 tokens', numeric: true }, { label: '费用', numeric: true }, { label: '耗时', numeric: true }, '详情'], rows: items.map((row) => {
        const other = parseOther(row.other);
        const cache = other.cache_tokens ?? other.cache_read_tokens ?? row.cache_read_tokens;
        return [h('span', { className: 'st-api-nowrap' }, dateTime(row.created_at)), h('div', { className: 'st-api-model' }, valueText(row.model_name), h('div', { className: 'st-api-muted st-api-small' }, '密钥：' + valueText(row.token_name))), number(row.prompt_tokens), number(row.completion_tokens), number(cache), quotaMoney(row.quota, summary), finite(row.use_time) ? number(row.use_time, 2) + ' s' : '—', h('details', { className: 'st-api-detail' }, h('summary', null, '计费详情'), h('div', { className: 'st-api-detail-body' }, h('dl', { className: 'st-api-kv' }, h('dt', null, '请求 ID'), h('dd', null, valueText(row.request_id)), h('dt', null, '分组'), h('dd', null, valueText(row.group)), h('dt', null, '记录类型'), h('dd', null, valueText(row.type)), h('dt', null, '流式'), h('dd', null, row.is_stream ? '是' : '否')), row.content ? h('p', { className: 'st-api-note' }, safeMessage(row.content)) : null, h('pre', { className: 'st-api-code' }, JSON.stringify(billingDetails(row.other), null, 2))))];
      }), empty: '所选条件下暂无请求日志' });
    }
    function TokenRows({ items, summary, onImport }) {
      const statuses = { 1: '可用', 2: '已禁用', 3: '已过期', 4: '额度用尽' };
      if (!items.length) return h(Empty, { title: '暂无可接入的密钥' });
      return h('ul', { className: 'st-api-access-grid' }, items.map((row) => {
        const active = Number(row.status) === 1;
        return h('li', { key: row.id, className: 'st-api-access-item' },
          h('div', { className: 'st-api-access-bar' },
            h('h3', null, valueText(row.name)),
            h(Badge, { good: active, error: Number(row.status) > 1 }, statuses[row.status] || valueText(row.status))),
          h('dl', { className: 'st-api-access-facts' },
            h('div', null, h('dt', null, '剩余额度'), h('dd', null, row.unlimited_quota ? '无限额度' : quotaMoney(row.remain_quota, summary))),
            h('div', null, h('dt', null, '已用额度'), h('dd', null, quotaMoney(row.used_quota, summary))),
            h('div', null, h('dt', null, '到期时间'), h('dd', null, Number(row.expired_time) === -1 ? '永不过期' : dateTime(row.expired_time))),
            h('div', null, h('dt', null, '最近访问'), h('dd', null, dateTime(row.accessed_time)))),
          h('div', { className: 'st-api-access-bar' },
            h('span', { className: 'st-api-muted' }, '分组 · ' + valueText(row.group)),
            h(Button, { onClick: () => onImport(row), disabled: !active }, '配置通道')));
      }));
    }
    function TopupRows({ items, summary }) {
      const statuses = { success: '成功', pending: '待支付', expired: '已过期', failed: '失败' };
      return h(Table, { headers: ['创建时间（上海）', { label: '充值金额（money）', numeric: true }, { label: 'amount（原始）', numeric: true }, '支付方式 / 提供方', '状态', '完成时间'], rows: items.map((row) => [dateTime(row.create_time), money(row.money, summary && summary.currency), number(row.amount, 4), h('div', null, valueText(row.payment_method), h('div', { className: 'st-api-muted st-api-small' }, valueText(row.payment_provider))), h(Badge, { good: row.status === 'success', error: row.status === 'failed' }, statuses[row.status] || valueText(row.status)), dateTime(row.complete_time)]), empty: '暂无充值记录' });
    }
    const effortLevels = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
    const initialCapabilities = () => ({ input: ['text', 'image'], enabled: true, values: { low: 'low', medium: 'medium', high: 'high' } });
    function ModelCapabilities({ value, change, error, update }) {
      const {input, enabled, values} = value;
      const setLevel = (level, wire) => {
        const next = {...values};
        if (wire === undefined) delete next[level]; else next[level] = wire;
        change({...value, values:next});
      };
      return h('fieldset', {className:'st-api-capabilities'},
        h('legend', null, update ? '本次新增模型 · 已有模型保留原配置' : '新增模型'),
        h('div', {className:'st-api-inline'}, '输入类型', ...['text','image'].map(type=>{
          const checked = input.includes(type), label = type === 'text' ? '文本' : '图片';
          return h('label',{className:'st-api-check',key:type},h('input',{type:'checkbox','aria-label':label,checked,disabled:checked && input.length===1,
            onChange:e=>change({...value,input:['text','image'].filter(k=>k===type?e.target.checked:input.includes(k))})}),label);
        })),
        h('label',{className:'st-api-access-bar'},'推理等级',h('input',{type:'checkbox',role:'switch',className:'st-api-toggle','aria-label':'推理等级','aria-checked':enabled,checked:enabled,onChange:e=>change({...value,enabled:e.target.checked})})),
        enabled ? h('details',null,h('summary',null,'档位 · '+(effortLevels.filter(k=>k in values).join(' / ') || '未选择')),
          h('div',{className:'st-api-efforts'},h('span',null,'档位'),h('span',null,'API 参数值'),
            effortLevels.map(level=>h(Fragment,{key:level},
              h('label',{className:'st-api-check'},h('input',{type:'checkbox','aria-label':'启用 '+level,checked:level in values,onChange:e=>setLevel(level,e.target.checked?(level==='off'?'':level):undefined)}),level),
              h('input',{className:'st-api-control','aria-label':level+' API 参数值',disabled:!(level in values),value:values[level] ?? '',maxLength:200,placeholder:level==='off'?'可留空':level,onChange:e=>setLevel(level,e.target.value)}))))) : null,
        error ? h('span',{role:'alert'},error) : null);
    }
    function GroupImportForm({ token, onClose }) {
      const catalog = useChannel();
      const operation = useChannel();
      const [providerId, setProviderId] = useState('st-api-' + (String(token.name || token.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || String(token.id)).slice(0, 50));
      const [displayName, setDisplayName] = useState('');
      const [api, setApi] = useState('openai-responses');
      const [apiKey, setApiKey] = useState('');
      const [allowUpdate, setAllowUpdate] = useState(false);
      const [plan, setPlan] = useState(null);
      const [selectedModels, setSelectedModels] = useState([]);
      const [caps, setCaps] = useState(initialCapabilities);
      const levels = effortLevels.filter(k => k in caps.values);
      const capError = !caps.enabled ? '' : !levels.some(k=>k!=='off') ? '至少选择一个非 off 档位。'
        : levels.some(k=>k!=='off' && !caps.values[k].trim()) ? '请填写已选档位的 API 参数值。' : '';
      const [modelSearch, setModelSearch] = useState('');
      const [notice, setNotice] = useState(null);
      const alive = useRef(true);
      const generation = useRef(0);
      useEffect(() => {
        alive.current = true;
        catalog.run('providers');
        return () => { alive.current = false; generation.current += 1; };
      }, []);
      const targets = catalog.state.data && Array.isArray(catalog.state.data.targets) ? catalog.state.data.targets : [];
      const target = targets.find((row) => row.id === providerId.trim());
      const validId = /^[a-z][a-z0-9-]{0,62}$/.test(providerId.trim());
      const unavailable = catalog.state.data && catalog.state.data.available === false;
      const csrfToken = catalog.state.data && catalog.state.data.csrfToken;
      const writeHeaders = { 'content-type': 'application/json', 'x-st-api-import-csrf': csrfToken || '' };
      const invalidate = () => { generation.current += 1; operation.cancel(); setPlan(null); setSelectedModels([]); setModelSearch(''); setNotice(null); };
      const preview = async (event) => {
        event.preventDefault();
        if (operation.state.busy || !validId || (target && !allowUpdate)) return;
        if (plan && plan.preview.keySource === 'input' && !apiKey.trim()) {
          setNotice({ error: true, text: '当前列表可直接勾选确认。重新读取前请重填 API Key。' });
          return;
        }
        const serial = ++generation.current;
        const payload = { tokenId: token.id, providerId: providerId.trim(), api, replaceExisting: allowUpdate };
        if (displayName.trim()) payload.displayName = displayName.trim();
        if (apiKey.trim()) payload.apiKey = apiKey.trim();
        setApiKey(''); setPlan(null); setSelectedModels([]); setModelSearch(''); setNotice(null);
        const result = await operation.run('providers/preview', { method: 'POST', mode: 'same-origin', headers: writeHeaders, body: JSON.stringify(payload) });
        if (!alive.current || serial !== generation.current) return;
        if (result && result.ok) { setCaps(initialCapabilities()); setPlan(result); }
        else if (result) setNotice({ error: true, text: result.message || '预览失败，请重新检查配置。' });
      };
      const commit = async () => {
        if (!plan || !selectedModels.length || capError || operation.state.busy) return;
        const modelOptions = {input:caps.input, reasoningEfforts:caps.enabled ? Object.fromEntries(levels.map(k=>[k,caps.values[k].trim() || null])) : false};
        const ticket = plan.ticket;
        const models = selectedModels.slice();
        const serial = ++generation.current;
        setPlan(null); setNotice(null);
        const result = await operation.run('providers/commit', { method: 'POST', mode: 'same-origin', headers: writeHeaders, body: JSON.stringify({ ticket, models, modelOptions }) });
        if (!alive.current || serial !== generation.current) return;
        if (result && result.ok) { setNotice({ error: false, text: result.message || '配置已保存；实际模型调用尚未验证。' }); catalog.run('providers'); }
        else if (result) setNotice({ error: true, text: result.message || '配置未保存，请重新预览。' });
      };
      const changeTarget = (event) => {
        const id = event.target.value;
        const chosen = targets.find((row) => row.id === id.trim());
        invalidate(); setAllowUpdate(false); setProviderId(id);
        if (chosen !== target) {
          setApiKey(''); setDisplayName(''); setApi(chosen?.api || 'openai-responses');
        }
      };
      const p = plan && plan.preview;
      const filteredModels = p ? p.models.filter((id) => id.toLowerCase().includes(modelSearch.trim().toLowerCase())) : [];
      const toggleModel = (id, checked) => setSelectedModels((old) => checked ? [...new Set([...old, id])] : old.filter((model) => model !== id));
      const editorHeading = useRef(null);
      useEffect(() => {
        editorHeading.current?.focus?.({ preventScroll: true });
        editorHeading.current?.scrollIntoView?.({ block: 'nearest' });
      }, []);
      return h('section', { className: 'st-api-access-editor', 'aria-label': '导入 DSH 通道' },
        h('div', { className: 'st-api-access-bar' },
          h('h2', { ref: editorHeading, tabIndex: -1 }, '配置通道 · ' + valueText(token.name)),
          h(Button, { onClick: onClose }, '返回列表')),
        h('div', { className: 'st-api-access-hint' }, '分组 · ' + valueText(token.group) + ' · 仅写入本机 DSH，不切换默认模型。'),
        catalog.state.busy ? h('p', { className: 'st-api-note', role: 'status' }, '正在读取 DSH 通道…') : null,
        catalog.state.error ? h(Alert, { error: true }, catalog.state.error, h(Button, { onClick: () => catalog.run('providers'), disabled: catalog.state.busy }, '重试读取 DSH 通道')) : null,
        unavailable ? h(Alert, { error: true }, catalog.state.data.reason || '当前 DSH 配置编辑服务不可用。') : null,
        h('details', { className: 'st-api-access-config', open: !p },
          h('summary', null, p ? '修改配置' : '通道配置'),
          h('form', { onSubmit: preview },
          h('div', { className: 'st-api-access-fields' },
            h('label', { className: 'st-api-field' }, '目标通道', h('select', { className: 'st-api-control', 'aria-label': 'DSH 目标通道', value: target ? target.id : '', onChange: changeTarget, disabled: operation.state.busy }, h('option', { value: '' }, '新增独立通道'), targets.map((row) => h('option', { key: row.id, value: row.id }, (row.displayName || row.id) + '（' + row.id + '）')))),
            h('label', { className: 'st-api-field' }, 'Provider ID', h('input', { className: 'st-api-control', 'aria-label': 'Provider ID', value: providerId, onChange: changeTarget, 'aria-invalid': !validId, disabled: operation.state.busy, autoComplete: 'off' }), !validId ? h('span', { role: 'alert' }, '请以小写字母开头，仅用小写字母、数字和连字符，最多 63 位。') : null),
            h('label', { className: 'st-api-field' }, '显示名称（可选）', h('input', { className: 'st-api-control', 'aria-label': '显示名称', value: displayName, placeholder: target ? '保留原名：' + target.displayName : '默认使用密钥名称', maxLength: 200, onChange: (event) => { invalidate(); setDisplayName(event.target.value); }, disabled: operation.state.busy, autoComplete: 'off' })),
            h('label', { className: 'st-api-field' }, '调用协议', h('select', { className: 'st-api-control', 'aria-label': 'DSH 调用协议', value: api, onChange: (event) => { invalidate(); setApi(event.target.value); }, disabled: operation.state.busy }, h('option', { value: 'openai-responses' }, 'OpenAI Responses'), h('option', { value: 'openai-completions' }, 'OpenAI Chat Completions'), h('option', { value: 'anthropic-messages' }, 'Anthropic Messages')))),
          h('label', { className: 'st-api-field', style: { marginTop: 10 } }, target && target.credentialConfigured ? 'API Key（可留空复用该通道已有凭据）' : 'API Key', h('input', { type: 'password', className: 'st-api-control st-api-input', 'aria-label': '导入通道 API Key', value: apiKey, onChange: (event) => { invalidate(); setApiKey(event.target.value); }, autoComplete: 'new-password', spellCheck: false, disabled: operation.state.busy, placeholder: '填写模型 API Key，请勿填面板令牌' })),
          target ? h('label', { className: 'st-api-check', style: { marginTop: 10, marginBottom: 10 } }, h('input', { type: 'checkbox', checked: allowUpdate, onChange: (event) => { invalidate(); setAllowUpdate(event.target.checked); }, disabled: operation.state.busy }), '我确认更新此通道，保留原有模型和参数') : null,
          h('div', { className: 'st-api-access-bar' }, h('span', { className: 'st-api-access-hint' }, p ? '修改或重读会清空选择。' : '请确认模型支持所选协议。'),
          h('button', { type: 'submit', className: 'st-api-button st-api-button-primary', disabled: operation.state.busy || catalog.state.busy || !csrfToken || unavailable || !validId || (Boolean(target) && !allowUpdate) }, operation.state.busy ? '处理中…' : p ? '重新读取模型列表' : '读取模型列表')))),
        operation.state.error ? h(Alert, { error: true }, operation.state.error) : null,
        notice ? h(Alert, { error: notice.error }, notice.text) : null,
        p ? h('section', { className: 'st-api-access-preview' },
          h('div', { className: 'st-api-access-bar' },
            h('h3', null, p.mode === 'update' ? '即将更新通道' : '即将新增通道'),
            h('span', { className: 'st-api-access-hint' }, '5 分钟内有效')),
          h('div', { className: 'st-api-access-summary' },
            h('strong', null, p.displayName), ' · ', p.providerId, ' · ', p.group || '—',
            h('div', { className: 'st-api-access-hint' }, p.api + ' · ' + p.baseURL),
            h('div', { className: 'st-api-access-hint' }, p.keySource === 'existing' ? '复用已有通道凭据' : '确认后将 API Key 存入 DSH 凭据服务')),
          h('div', { className: 'st-api-toolbar' }, h('input', { type: 'search', className: 'st-api-control', 'aria-label': '搜索可导入模型', placeholder: '搜索模型', value: modelSearch, onChange: (event) => setModelSearch(event.target.value), disabled: operation.state.busy }), h('div', { className: 'st-api-controls' }, h(Button, { onClick: () => setSelectedModels((old) => [...new Set([...old, ...filteredModels])]), disabled: operation.state.busy || !filteredModels.length }, '全选当前列表'), h(Button, { onClick: () => setSelectedModels([]), disabled: operation.state.busy || !selectedModels.length }, '清空选择'))),
          h('div', { className: 'st-api-model-picker', role: 'group', 'aria-label': '勾选导入模型' }, filteredModels.length ? filteredModels.map((id) => h('label', { key: id, className: 'st-api-model-choice' }, h('input', { type: 'checkbox', 'aria-label': '导入模型 ' + id, checked: selectedModels.includes(id), disabled: operation.state.busy, onChange: (event) => toggleModel(id, event.target.checked) }), h('span', null, id))) : h('p', { className: 'st-api-note' }, '没有匹配的模型。')),
          h(ModelCapabilities, {value:caps, change:setCaps, error:capError, update:p.mode==='update'}),
          h('div', { className: 'st-api-access-bar' },
            h('span', { role: 'status' }, '已勾选 ' + selectedModels.length + ' / ' + p.models.length + ' 个',
              modelSearch.trim() && selectedModels.some((id) => !filteredModels.includes(id)) ? '（含筛选外的选项）' : null),
            h(Button, { primary: true, onClick: commit, disabled: operation.state.busy || !selectedModels.length || Boolean(capError) }, '确认写入 DSH'))) : null);
    }

    function PagedView({ kind, days, refresh, initial, summary }) {
      const channel = useChannel();
      const [page, setPage] = useState(1);
      const [importToken, setImportToken] = useState(null);
      const [pageSize, setPageSize] = useState(20);
      const [modelDraft, setModelDraft] = useState('');
      const [tokenDraft, setTokenDraft] = useState('');
      const [filters, setFilters] = useState({ model: '', tokenName: '' });
      const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize), days: String(days), model: filters.model, tokenName: filters.tokenName }).toString();
      const path = kind + '?' + query;
      useEffect(() => { channel.run(path + (refresh ? '&force=1' : ''), {}, path); }, [path, refresh]);
      const result = channel.state.dataTag === path ? channel.state.data : null;
      const preview = !result && page === 1 && !filters.model && !filters.tokenName ? initial : null;
      const data = result && result.ok ? result.data : preview && preview.ok ? preview.data : null;
      const items = itemsOf(data);
      const total = data && finite(data.total) ? Number(data.total) : null;
      const pageCount = total === null ? null : Math.max(1, Math.ceil(total / pageSize));
      const isPreview = Boolean(preview && !result);
      const RowComponent = kind === 'logs' ? LogRows : kind === 'tokens' ? TokenRows : TopupRows;
      const title = kind === 'logs' ? '请求日志' : kind === 'tokens' ? '模型接入' : '充值记录';
      if (kind === 'tokens' && importToken) return h(Card, null,
        h(GroupImportForm, { key: String(importToken.id), token: importToken, onClose: () => setImportToken(null) }));
      return h(Card, { title: kind === 'tokens' ? '模型接入' : kind === 'logs' ? null : title }, kind === 'logs' ? h('form', { className: 'st-api-toolbar', onSubmit: (event) => { event.preventDefault(); setPage(1); setFilters({ model: modelDraft.trim(), tokenName: tokenDraft.trim() }); } }, h('div', { className: 'st-api-filters' }, h('label', { className: 'st-api-field' }, '模型', h('input', { className: 'st-api-control', value: modelDraft, onChange: (event) => setModelDraft(event.target.value), placeholder: '模型筛选' })), h('label', { className: 'st-api-field' }, '密钥名称', h('input', { className: 'st-api-control', value: tokenDraft, onChange: (event) => setTokenDraft(event.target.value), placeholder: '密钥名称筛选' })), h('button', { type: 'submit', className: 'st-api-button' }, '筛选'), h(Button, { onClick: () => { setModelDraft(''); setTokenDraft(''); setFilters({ model: '', tokenName: '' }); setPage(1); } }, '重置'))) : null,
        channel.state.error ? h(Alert, { error: true }, channel.state.error, h(Button, { onClick: () => channel.run(path, {}, path) }, '重试')) : null,
        result && !result.ok ? h(Alert, { error: true }, resultMessage(result, title)) : null,
        isPreview ? h('p', { className: 'st-api-note', role: 'status' }, channel.state.busy ? '正在更新…' : '显示最近 ' + items.length + ' 条预览') : null,
        h('div', { 'aria-busy': channel.state.busy }, !data && channel.state.busy ? h(Empty, { title: '正在获取' + title + '…' }) : h(RowComponent, { items, summary, onImport: setImportToken })),
        h('div', { className: 'st-api-pagination' }, h('span', null, '共 ' + (total === null ? '—' : number(total)) + ' 条 · 第 ' + page + (pageCount === null ? '' : ' / ' + pageCount) + ' 页'), h('div', { className: 'st-api-controls' }, h('label', { className: 'st-api-inline' }, '每页', h('select', { className: 'st-api-control', value: pageSize, onChange: (event) => { setPageSize(Number(event.target.value)); setPage(1); }, 'aria-label': title + '每页条数' }, [20, 50, 100].map((n) => h('option', { key: n, value: n }, n)))), h(Button, { onClick: () => setPage((old) => Math.max(1, old - 1)), disabled: page <= 1 || channel.state.busy }, '上一页'), h(Button, { onClick: () => setPage((old) => old + 1), disabled: channel.state.busy || isPreview || !data || (pageCount === null ? items.length < pageSize : page >= pageCount) }, '下一页'))));
    }
    function Subscription({ overview }) {
      const data = dataOf(overview, 'subscription');
      const subscriptions = data && (Array.isArray(data.subscriptions) ? data.subscriptions : Array.isArray(data) ? data : []);
      const history = data && Array.isArray(data.all_subscriptions) ? data.all_subscriptions : [];
      const preferences = { subscription_first: '优先订阅', wallet_first: '优先钱包', subscription_only: '仅订阅', wallet_only: '仅钱包' };
      return h(Card, { title: '订阅', note: data ? '扣费偏好：' + (preferences[data.billing_preference] || valueText(data.billing_preference)) : undefined }, h(ResultNotice, { overview, name: 'subscription' }),
        data ? subscriptions.length ? subscriptions.map((item, i) => h('details', { key: i, className: 'st-api-detail' }, h('summary', null, valueText(item.name || item.plan_name || item.plan && item.plan.title || '订阅 ' + (i + 1))), h('pre', { className: 'st-api-code' }, JSON.stringify(safeDetails(item), null, 2)))) : h(Empty, { title: '当前没有订阅' }) : h(Empty, { title: '订阅信息暂不可用' }),
        history.length ? h('details', { className: 'st-api-detail' }, h('summary', null, '全部订阅记录（' + history.length + '）'), h('pre', { className: 'st-api-code' }, JSON.stringify(safeDetails(history), null, 2))) : null);
    }
    const SEVERITY = { high: '需要处理', medium: '值得留意', low: '预期行为' };
    const KIND_NAMES = { cache: '缓存', retry: '重试', error: '失败', slow: '响应慢', context: '上下文' };
    const MARK_NAMES = { pricing: '计费倍率变化', model: '切换模型', compaction: '上下文压缩', 'compaction-failed': '压缩失败', retry: '重试', error: '本轮失败', aborted: '用户中止', prune: '裁剪旧结果' };
    const shortTokens = (n) => !finite(n) ? '—' : n >= 1e6 ? (Math.round(n / 1e5) / 10) + 'M' : n >= 1e4 ? Math.round(n / 1000) + 'k' : n >= 1e3 ? (Math.round(n / 100) / 10) + 'k' : String(n);
    const pct = (v) => finite(v) ? Math.round(Number(v) * 100) + '%' : '—';
    const secs = (ms) => finite(ms) ? (ms >= 10000 ? String(Math.round(ms / 1000)) : (Math.round(ms / 100) / 10).toFixed(1)) + ' 秒' : '—';
    function ago(value) {
      if (!finite(value)) return '—';
      const diff = Date.now() - Number(value);
      if (diff < 60000) return '刚刚';
      if (diff < 3600000) return Math.round(diff / 60000) + ' 分钟前';
      if (diff < 86400000) return Math.round(diff / 3600000) + ' 小时前';
      return dateTime(Number(value));
    }

    function SessionList({ onOpen, refresh }) {
      const channel = useChannel();
      const [onlyIssues, setOnlyIssues] = useState(false);
      useEffect(() => { channel.run('sessions?limit=40' + (refresh ? '&force=1' : ''), {}, 'list'); }, [refresh]);
      const data = channel.state.data;
      const rows = data && Array.isArray(data.rows) ? data.rows : [];
      const shown = onlyIssues ? rows.filter((row) => row.attention > 0) : rows;
      return h(Card, { title: '最近的会话', note: '按 DSH 本地会话记录逐次请求分析。标出缓存未命中、失败重试、明显变慢和余额不足等情况，点开看发生在哪一次请求。' },
        h('div', { className: 'st-api-toolbar' }, h('label', { className: 'st-api-check' }, h('input', { type: 'checkbox', checked: onlyIssues, onChange: (event) => setOnlyIssues(event.target.checked) }), '只看有问题的会话'), h('span', { className: 'st-api-muted st-api-small' }, data ? '最近 ' + number(data.scanned) + ' 个会话中 ' + number(rows.length) + ' 个有模型请求' + (data.skipped ? '，' + data.skipped + ' 个无法读取' : '') : '')),
        channel.state.error ? h(Alert, { error: true }, channel.state.error, h(Button, { onClick: () => channel.run('sessions?limit=40&force=1', {}, 'list') }, '重试')) : null,
        data && data.status === 'unavailable' ? h(Empty, { title: '会话记录不可用', children: data.reason }) : null,
        !data && channel.state.busy ? h(Empty, { title: '正在读取会话记录…', children: '首次读取需要解压全部会话，可能要十几秒。' }) : null,
        data && data.status !== 'unavailable' && !shown.length ? h(Empty, { title: onlyIssues ? '最近的会话都没有发现问题' : '暂无会话' }) : null,
        shown.length ? h('ul', { className: 'st-api-sessions' }, shown.map((row) => h('li', { key: row.id }, h('button', { type: 'button', className: 'st-api-session', onClick: () => onOpen(row.id) },
          h('div', { className: 'st-api-session-main' },
            h('span', { className: 'st-api-session-title' }, (row.origin === 'subagent' ? '↳ ' : '') + (row.title || row.id)),
            h('span', { className: 'st-api-session-meta' }, ago(row.lastTime) + ' · ' + row.requests + ' 次请求 · 输入 ' + shortTokens(row.prompt) + ' · 缓存 ' + pct(row.cacheRate) + ' · ' + (row.models || []).map((m) => m.model).join(' / ')),
            row.headline ? h('span', { className: 'st-api-session-headline' + (row.severity === 'high' ? ' is-high' : '') }, row.headline + (row.attention > 1 ? ' 等 ' + row.attention + ' 处' : '')) : null),
          row.attention ? h(Badge, { error: row.severity === 'high', warn: row.severity !== 'high' }, row.attention + ' 处') : h(Badge, { good: true }, '正常'))))) : null);
    }

    const EVENT_STYLE = {
      model: { color: '#4878e8', shape: 'diamond', lane: 0 },
      pricing: { color: '#138c8a', shape: 'hex', lane: 1 },
      compaction: { color: '#9860cf', shape: 'circle', lane: 2 },
      prune: { color: '#748094', shape: 'square', lane: 2 },
      aborted: { color: '#748094', shape: 'cross', lane: 3 },
      error: { color: '#db5454', shape: 'triangle', lane: 3 },
      'compaction-failed': { color: '#db5454', shape: 'triangle', lane: 2 },
      retry: { color: '#c88a20', shape: 'square', lane: 3 },
    };
    function eventLabel(marker) {
      const base = MARK_NAMES[marker.kind] || marker.kind;
      if (marker.kind === 'model') return base + '：' + marker.from + ' → ' + marker.to;
      if (marker.kind === 'pricing') return base + '：' + number(marker.from, 4) + 'x → ' + number(marker.to, 4) + 'x' + (marker.group ? ' · ' + marker.group : '');
      if (marker.kind === 'prune' && finite(marker.tokens)) return base + '：' + shortTokens(marker.tokens) + ' tokens';
      return base + (marker.code ? ' · ' + marker.code : '');
    }
    function EventGlyph({ kind, x = 0, y = 0, size = 4 }) {
      const spec = EVENT_STYLE[kind] || EVENT_STYLE.prune;
      const props = { fill: spec.color, stroke: spec.color, strokeWidth: 1.4 };
      if (spec.shape === 'circle') return h('circle', { ...props, cx: x, cy: y, r: size });
      if (spec.shape === 'cross') return h('path', { ...props, fill: 'none', d: 'M' + (x - size) + ',' + (y - size) + 'L' + (x + size) + ',' + (y + size) + 'M' + (x + size) + ',' + (y - size) + 'L' + (x - size) + ',' + (y + size) });
      if (spec.shape === 'diamond') return h('polygon', { ...props, points: x + ',' + (y - size - 1) + ' ' + (x + size + 1) + ',' + y + ' ' + x + ',' + (y + size + 1) + ' ' + (x - size - 1) + ',' + y });
      if (spec.shape === 'triangle') return h('polygon', { ...props, points: x + ',' + (y - size - 1) + ' ' + (x + size + 1) + ',' + (y + size) + ' ' + (x - size - 1) + ',' + (y + size) });
      if (spec.shape === 'hex') return h('polygon', { ...props, points: (x - size) + ',' + y + ' ' + (x - size / 2) + ',' + (y - size) + ' ' + (x + size / 2) + ',' + (y - size) + ' ' + (x + size) + ',' + y + ' ' + (x + size / 2) + ',' + (y + size) + ' ' + (x - size / 2) + ',' + (y + size) });
      return h('rect', { ...props, x: x - size, y: y - size, width: size * 2, height: size * 2, rx: 1 });
    }
    function RequestRange({ count, first, last, onChange }) {
      const max = Math.max(0, count - 1);
      const startPercent = max ? first / max * 100 : 0;
      const endPercent = max ? last / max * 100 : 100;
      return h('div', { className: 'st-api-range', role: 'group', 'aria-label': '请求范围缩放' },
        h('div', { className: 'st-api-range-track' },
          h('div', { className: 'st-api-range-rail' }),
          h('div', { className: 'st-api-range-selected', style: { left: startPercent + '%', right: (100 - endPercent) + '%' } }),
          h('input', { type: 'range', min: 0, max, step: 1, value: first, disabled: count < 2, className: 'st-api-range-input', style: { zIndex: first === max ? 4 : 2 }, 'aria-label': '起始请求', 'aria-valuetext': '请求 #' + (first + 1), onChange: (event) => onChange(Math.min(last, Math.max(0, Math.round(Number(event.target.value)))), last) }),
          h('input', { type: 'range', min: 0, max, step: 1, value: last, disabled: count < 2, className: 'st-api-range-input', style: { zIndex: 3 }, 'aria-label': '结束请求', 'aria-valuetext': '请求 #' + (last + 1), onChange: (event) => onChange(first, Math.max(first, Math.min(max, Math.round(Number(event.target.value))))) })),
        h('div', { className: 'st-api-range-caption' }, h('span', null, count ? '#' + (first + 1) + ' — #' + (last + 1) + ' · ' + (last - first + 1) + ' / ' + count + ' 次请求' : '暂无请求'), h(Button, { onClick: () => onChange(0, max), disabled: first === 0 && last === max }, '全部范围')),
        h('p', { className: 'st-api-note st-api-note-last' }, '拖动左右端点缩放；图表、事件和下方“需要关注”只显示选中范围。'));
    }
    // Preserve original request indices while slicing the visible chart and diagnosis.
    function findingsInRange(anomalies, firstIndex, lastIndex, visibleSteps) {
      const completed = visibleSteps.filter((s) => s.complete).length;
      return anomalies.flatMap((item) => {
        const original = Array.isArray(item.steps) && item.steps.length ? item.steps : [item.stepIndex];
        const indices = original.filter((i) => Number.isInteger(i) && i >= firstIndex && i <= lastIndex);
        if (!indices.length) return [];
        let scoped = { ...item, steps: indices, stepIndex: Math.max(...indices), rangeFirst: Math.min(...indices), rangeLast: Math.max(...indices) };
        if (Array.isArray(item.occurrences)) {
          const hits = item.occurrences.filter((o) => o.stepIndex >= firstIndex && o.stepIndex <= lastIndex);
          if (!hits.length) return [];
          const missed = hits.reduce((sum, o) => sum + (finite(o.missedTokens) ? Number(o.missedTokens) : 0), 0);
          scoped = { ...scoped, title: '偶发缓存未命中 ' + hits.length + ' 次', missedTokens: missed,
            facts: '选中范围内 ' + hits.length + ' 次请求的缓存利用降到 20% 以下，随后恢复，占本范围已完成请求的 ' + pct(completed ? hits.length / completed : null) + '；相对前一次命中水平，约 ' + shortTokens(missed) + ' tokens 未能复用缓存（估算，不是额外费用）。涉及请求 ' + hits.map((o) => '#' + (o.stepIndex + 1)).join('、') + '。' };
        } else if (original.some((i) => Number.isInteger(i) && (i < firstIndex || i > lastIndex))) {
          const affected = visibleSteps.filter((s) => indices.includes(s.index));
          scoped.facts = item.kind === 'cache'
            ? '选中范围内请求 ' + indices.map((i) => '#' + (i + 1)).join('、') + ' 延续了缓存偏低现象，缓存读取合计 ' + shortTokens(affected.reduce((n, s) => n + (s.cacheRead || 0), 0)) + ' tokens。起点在当前范围之外，以下原因仅作为前序背景。'
            : '该现象影响选中范围内请求 ' + indices.map((i) => '#' + (i + 1)).join('、') + '；起点在当前范围之外。';
        }
        return [scoped];
      }).sort((a, b) => b.rangeLast - a.rangeLast);
    }
    function Timeline({ steps, markers, anomalies, metric, selected, onSelect, rangeControl }) {
      const figureRef = useRef(null);
      const [width, setWidth] = useState(840);
      useEffect(() => {
        if (!figureRef.current || typeof ResizeObserver !== 'function') return undefined;
        const observer = new ResizeObserver((entries) => { const measured = entries[0] && entries[0].contentRect.width; if (measured > 0) setWidth(Math.max(320, Math.min(1400, Math.round(measured)))); });
        observer.observe(figureRef.current);
        return () => observer.disconnect();
      }, []);
      if (!steps.length) return h(Empty, { title: '这个会话没有模型请求' });
      const left = 56, right = width - 18, top = 22, bottom = 196;
      const n = steps.length;
      const slot = (right - left) / n;
      const barW = Math.max(.5, Math.min(18, slot * .72));
      const localIndex = new Map(steps.map((s, i) => [s.index, i]));
      const cx = (i) => left + slot * (i + .5);
      const value = (s) => metric === 'tokens' ? s.prompt : metric === 'output' ? s.output : metric === 'time' ? s.durationMs : metric === 'cost' ? (s.relay ? s.relay.cost : null) : s.prompt;
      const max = Math.max(1, ...steps.map((s) => finite(value(s)) ? value(s) : 0)) * 1.08;
      const y = (v) => bottom - (v / max) * (bottom - top);
      const flagged = new Set(); anomalies.forEach((a) => (a.steps || [a.stepIndex]).forEach((i) => { if (localIndex.has(i) && a.severity !== 'low') flagged.add(i); }));
      const ticks = [0, max / 2, max];
      const fmt = (v) => metric === 'time' ? secs(v) : metric === 'cost' ? number(v, 4) : shortTokens(Math.round(v));
      const rateLine = metric === 'tokens' ? steps.map((s, i) => finite(s.cacheRate) ? (i && finite(steps[i - 1].cacheRate) ? 'L' : 'M') + cx(i).toFixed(1) + ',' + (bottom - s.cacheRate * (bottom - top)).toFixed(1) : '').join(' ') : '';
      const labelEvery = Math.max(1, Math.ceil(n / Math.max(4, Math.floor((right - left) / 46))));
      const unit = { tokens: '输入 tokens', output: '输出 tokens', time: '耗时', cost: '中转站实扣费用' }[metric];
      const events = markers.filter((m) => localIndex.has(m.stepIndex));
      const legendKinds = ['model', 'pricing', 'compaction', 'prune', 'aborted', 'retry', 'error', 'compaction-failed'];
      const activate = (event, index) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(index); } };
      return h('figure', { className: 'st-api-tl st-api-chart', ref: figureRef }, h('svg', { viewBox: '0 0 ' + width + ' 302', role: 'img', 'aria-label': '按请求顺序的' + unit + '图，共 ' + n + ' 次请求，' + flagged.size + ' 次请求有问题。范围 #' + (steps[0].index + 1) + ' — #' + (steps[n - 1].index + 1) },
        localIndex.has(selected) ? h('rect', { className: 'st-api-tl-focus', x: cx(localIndex.get(selected)) - slot / 2, y: top - 8, width: slot, height: bottom - top + 8 }) : null,
        ticks.map((t, i) => h('g', { key: 'g' + i }, h('line', { className: 'st-api-chart-grid', x1: left, x2: right, y1: y(t), y2: y(t) }), h('text', { x: left - 6, y: y(t) + 4, textAnchor: 'end' }, fmt(t)))),
        steps.map((s, i) => {
          const v = value(s);
          if (!finite(v) || !s.complete) return h('rect', { key: 'b' + s.index, className: 'st-api-tl-none', x: cx(i) - barW / 2, y: bottom - 3, width: barW, height: 3 });
          if (metric === 'tokens') {
            const cached = s.cacheRead || 0;
            return h('g', { key: 'b' + s.index }, h('rect', { className: 'st-api-tl-cached', x: cx(i) - barW / 2, y: y(v), width: barW, height: Math.max(0, y(v - cached) - y(v)) }), h('rect', { className: 'st-api-tl-fresh', x: cx(i) - barW / 2, y: y(v - cached), width: barW, height: Math.max(0, bottom - y(v - cached)) }));
          }
          return h('rect', { key: 'b' + s.index, className: flagged.has(s.index) ? 'st-api-tl-bar-bad' : 'st-api-tl-bar', x: cx(i) - barW / 2, y: y(v), width: barW, height: Math.max(1, bottom - y(v)) });
        }),
        rateLine ? h('path', { className: 'st-api-tl-rate', d: rateLine }) : null,
        [...flagged].map((i) => h('circle', { key: 'f' + i, className: 'st-api-tl-flag', cx: cx(localIndex.get(i)), cy: top - 10, r: 3.2 })),
        steps.map((s, i) => h('rect', { key: 'h' + s.index, className: 'st-api-tl-hit', 'data-request-index': s.index, x: cx(i) - slot / 2, y: top - 14, width: slot, height: bottom - top + 14, tabIndex: 0, role: 'button', 'aria-label': '查看请求 #' + (s.index + 1), onKeyDown: (event) => activate(event, s.index), onClick: () => onSelect(s.index) }, h('title', null, '#' + (s.index + 1) + ' · ' + (s.model || '未知模型') + ' · 输入 ' + shortTokens(s.prompt) + ' · 缓存 ' + pct(s.cacheRate) + ' · ' + secs(s.durationMs)))),
        ['模型', '倍率', '上下文', '请求'].map((label, lane) => h('g', { key: 'lane' + lane }, h('text', { x: left - 6, y: bottom + 20 + lane * 18, textAnchor: 'end' }, label), h('line', { className: 'st-api-chart-grid', x1: left, x2: right, y1: bottom + 16 + lane * 18, y2: bottom + 16 + lane * 18 }))),
        events.map((marker, k) => {
          const spec = EVENT_STYLE[marker.kind] || EVENT_STYLE.prune;
          const x = cx(localIndex.get(marker.stepIndex));
          const atY = bottom + 16 + spec.lane * 18;
          const label = '#' + (marker.stepIndex + 1) + ' · ' + eventLabel(marker) + ' · ' + dateTime(marker.time);
          return h('g', { key: 'm' + k, className: 'st-api-tl-event', role: 'button', tabIndex: 0, 'data-event-kind': marker.kind, 'aria-label': label, onKeyDown: (event) => activate(event, marker.stepIndex), onClick: () => onSelect(marker.stepIndex) }, h('title', null, label), h(EventGlyph, { kind: marker.kind, x, y: atY }), h('rect', { fill: 'transparent', x: x - 6, y: atY - 7, width: 12, height: 14 }));
        }),
        steps.map((s, i) => i % labelEvery === 0 || i === n - 1 ? h('text', { key: 'x' + s.index, x: cx(i), y: 291, textAnchor: 'middle' }, '#' + (s.index + 1)) : null)),
        rangeControl,
        h('div', { className: 'st-api-legend' },
          metric === 'tokens' ? [h('span', { key: 'a' }, h('i', { className: 'st-api-swatch', style: { background: 'var(--st-accent,#4e6ef2)' } }), '非缓存读取输入（含缓存写入）'), h('span', { key: 'b' }, h('i', { className: 'st-api-swatch', style: { background: 'var(--st-accent,#4e6ef2)', opacity: .32 } }), '缓存读取'), h('span', { key: 'c' }, h('i', { className: 'st-api-swatch', style: { background: 'var(--st-success,#278154)', height: 2 } }), '缓存利用率（0–100%）')] : null,
          h('span', null, h('i', { className: 'st-api-swatch', style: { background: '#db5454', borderRadius: '50%' } }), '图顶红点：需要关注'),
          legendKinds.map((kind) => h('span', { key: kind }, h('svg', { className: 'st-api-event-key', width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': true }, h(EventGlyph, { kind, x: 7, y: 7, size: 3 })), MARK_NAMES[kind]))),
        h('details', { className: 'st-api-event-list' }, h('summary', null, '选中范围内的事件 ' + events.length + ' 个（点击查看请求）'),
          events.length ? h('ul', null, events.slice().sort((a, b) => b.stepIndex - a.stepIndex || (b.time || 0) - (a.time || 0)).map((marker, i) => h('li', { key: i }, h('button', { type: 'button', onClick: () => onSelect(marker.stepIndex) }, '#' + (marker.stepIndex + 1) + ' · ' + eventLabel(marker) + ' · ' + dateTime(marker.time))))) : h('p', { className: 'st-api-note' }, '这个范围没有事件标记。')));
    }

    function Finding({ item, active, onSelect, steps }) {
      return h('li', { className: 'st-api-finding' + (active ? ' is-active' : '') }, h('button', { type: 'button', className: 'st-api-finding-button', onClick: () => onSelect(item.stepIndex) },
        h('div', { className: 'st-api-finding-head' }, h(Badge, { error: item.severity === 'high', warn: item.severity === 'medium' }, SEVERITY[item.severity]), h('span', { className: 'st-api-muted st-api-small' }, KIND_NAMES[item.kind] || item.kind), h('strong', null, item.title)),
        h('div', { className: 'st-api-muted st-api-small' }, (Number.isInteger(item.rangeLast) ? '#' + (item.rangeLast + 1) + ' · ' : '') + dateTime(steps && steps[item.rangeLast] && (steps[item.rangeLast].start || steps[item.rangeLast].end))),
        h('div', { className: 'st-api-finding-line' }, h('span', { className: 'st-api-finding-label' }, '事实'), h('span', null, item.facts)),
        h('div', { className: 'st-api-finding-line' }, h('span', { className: 'st-api-finding-label' }, item.inferred ? '推测' : '原因'), h('span', null, item.cause))));
    }

    function StepDetail({ step, markers, currency }) {
      if (!step) return h(Empty, { title: '选择一次请求', children: '点击图上的柱子或右侧的问题，查看该次请求的详细数据。' });
      const related = markers.filter((m) => m.stepIndex === step.index);
      const r = step.relay;
      return h(Fragment, null,
        h('dl', { className: 'st-api-kv' },
          h('dt', null, '位置'), h('dd', null, '第 ' + step.turn + ' 轮第 ' + step.step + ' 步 · ' + dateTime(step.start)),
          h('dt', null, '模型'), h('dd', null, (step.model || '—') + (step.provider ? ' · ' + step.provider : '')),
          h('dt', null, '输入'), h('dd', null, step.complete ? number(step.prompt) + ' tokens（普通输入 ' + number(step.input) + '，缓存读取 ' + number(step.cacheRead) + (step.cacheWrite ? '，缓存写入 ' + number(step.cacheWrite) : '') + '）' : '没有返回用量'),
          h('dt', null, '缓存利用'), h('dd', null, pct(step.cacheRate)),
          h('dt', null, '输出'), h('dd', null, step.complete ? number(step.output) + ' tokens' : '—'),
          h('dt', null, '耗时'), h('dd', null, secs(step.durationMs) + (step.idleBeforeMs >= 60000 ? '（此前空闲 ' + secs(step.idleBeforeMs) + '）' : '')),
          h('dt', null, '重试'), h('dd', null, step.retries ? step.retries + ' 次 · ' + step.retryCodes.join('、') : '无'),
          related.length ? h('dt', null, '同时发生') : null, related.length ? h('dd', null, related.map(eventLabel).join('；')) : null),
        h('p', { className: 'st-api-card-title', style: { marginTop: 14 } }, '中转站记录'),
        r ? h('dl', { className: 'st-api-kv' },
          h('dt', null, '实际扣费'), h('dd', null, finite(r.cost) ? money(r.cost, currency) : number(r.quota) + ' quota'),
          h('dt', null, '请求发生时倍率'), h('dd', null, finite(r.effectiveGroupRatio) ? number(r.effectiveGroupRatio, 4) + 'x' + (finite(r.userGroupRatio) && r.userGroupRatio >= 0 ? '（用户专属倍率）' : '（分组倍率）') : '日志未提供'),
          h('dt', null, '费用来源'), h('dd', null, '当次日志 quota 实扣，未套用当前价目'),
          h('dt', null, '首字时间'), h('dd', null, secs(r.firstTokenMs)),
          h('dt', null, '站点耗时'), h('dd', null, secs(r.useTimeMs)),
          h('dt', null, '站点记录缓存'), h('dd', null, finite(r.cacheTokens) ? number(r.cacheTokens) + ' tokens' : '—'),
          h('dt', null, '分组 / 渠道'), h('dd', null, valueText(r.group) + ' · ' + valueText(r.channel)),
          r.tier ? h('dt', null, '计费档位') : null, r.tier ? h('dd', null, r.tier) : null)
          : h('p', { className: 'st-api-note' }, step.complete ? '没有找到能确认对应的中转站记录。可能这次请求没走该中转站，或记录超出了读取范围。' : '这次请求没有完成，中转站可能没有计费记录。'));
    }

    function SessionDetail({ id, refresh, onBack }) {
      const channel = useChannel();
      const [metric, setMetric] = useState('tokens');
      const [selected, setSelected] = useState(null);
      const [windowRange, setWindowRange] = useState({ id, first: null, last: null });
      const path = 'session?id=' + encodeURIComponent(id);
      useEffect(() => { setSelected(null); channel.run(path + (refresh ? '&force=1' : ''), {}, path); }, [path, refresh]);
      const data = channel.state.dataTag === path ? channel.state.data : null;
      const back = onBack ? h(Button, { onClick: onBack }, '← 返回会话列表') : null;
      if (!data) return h(Fragment, null, h('div', { className: 'st-api-toolbar' }, back), channel.state.error ? h(Alert, { error: true }, channel.state.error, h(Button, { onClick: () => channel.run(path, {}, path) }, '重试')) : h(Empty, { title: '正在分析会话…', children: '正在读取会话记录并与中转站记录逐条对应。' }));
      if (data.status !== 'ok') return h(Fragment, null, h('div', { className: 'st-api-toolbar' }, back), h(Empty, { title: '无法打开这个会话', children: data.reason }));
      const s = data.summary;
      const relay = data.relay || {};
      const endIndex = Math.max(0, data.steps.length - 1);
      const defaultFirst = Math.max(0, endIndex - DEFAULT_REQUEST_WINDOW + 1);
      const first = windowRange.id === id && windowRange.first !== null ? Math.min(endIndex, windowRange.first) : defaultFirst;
      const last = windowRange.id === id && windowRange.last !== null ? Math.max(first, Math.min(endIndex, windowRange.last)) : endIndex;
      const visibleSteps = data.steps.slice(first, last + 1);
      const visibleMarkers = data.markers.filter((m) => Number.isInteger(m.stepIndex) && m.stepIndex >= first && m.stepIndex <= last);
      const scoped = findingsInRange(data.anomalies, first, last, visibleSteps);
      const important = scoped.filter((a) => a.severity !== 'low');
      const expected = scoped.filter((a) => a.severity === 'low');
      const step = selected !== null && selected >= first && selected <= last ? data.steps[selected] : null;
      const select = (i) => { if (Number.isInteger(i) && i >= first && i <= last) setSelected(i); };
      const changeRange = (from, to) => { setWindowRange({ id, first: from, last: to === endIndex ? null : to }); if (selected !== null && (selected < from || selected > to)) setSelected(null); };
      const rangeControl = h(RequestRange, { count: data.steps.length, first, last, onChange: changeRange });
      const metrics = [
        ['请求', number(s.requests), s.turns + ' 轮对话 · ' + (s.models || []).map((m) => m.model + ' ×' + m.requests).join('，')],
        ['输入', shortTokens(s.prompt), '缓存读取 ' + shortTokens(s.cacheRead) + ' · 缓存利用 ' + pct(s.cacheRate)],
        ['输出', shortTokens(s.output), '中位耗时 ' + secs(s.medianDurationMs)],
        ['稳定性', s.errors || s.retries ? (s.errors ? s.errors + ' 次失败' : '') + (s.errors && s.retries ? ' · ' : '') + (s.retries ? s.retries + ' 次重试' : '') : '无失败', s.compactions ? s.compactions + ' 次上下文压缩' : '没有压缩'],
        ['中转站费用', relay.status === 'ok' && finite(relay.cost) ? money(relay.cost, relay.currency) : '—', relay.status === 'ok' ? '已对应 ' + relay.matched + ' / ' + relay.eligible + ' 次请求' + (relay.partial ? '（记录较多，只读取了一部分）' : '') + (relay.otherProviders && relay.otherProviders.length ? '；' + relay.otherProviders.map((p) => p.provider + ' ' + p.requests + ' 次').join('、') + ' 未走此中转站' : '') : (relay.reason || '未读取')],
      ];
      return h(Fragment, null,
        h('div', { className: 'st-api-toolbar' }, back, h('span', { className: 'st-api-muted st-api-small' }, dateTime(s.firstTime) + ' — ' + dateTime(s.lastTime))),
        h('h2', { className: 'st-api-heading', style: { fontSize: 19, marginBottom: 14 } }, (data.session.origin === 'subagent' ? '↳ ' : '') + (data.session.title || data.session.id)),
        s.quotaBlocked ? h(Alert, { error: true }, '这个会话里有请求因中转站余额不足被拒绝。') : null,
        h('div', { className: 'st-api-grid' }, metrics.map(([label, value, note]) => h('section', { className: 'st-api-metric', key: label }, h('div', { className: 'st-api-metric-label' }, label), h('div', { className: 'st-api-metric-value' }, value), h('div', { className: 'st-api-metric-note' }, note)))),
        h('div', { className: 'st-api-split' },
          h('div', null,
            h(Card, { title: '逐次请求', note: '横轴为原始请求编号，默认显示最近 200 条（含最新请求）。模型、倍率、上下文和请求事件各占一行；鼠标悬停或点击标记可查看说明。' },
              h('div', { className: 'st-api-toolbar' }, h('div', { className: 'st-api-seg', role: 'group', 'aria-label': '图表指标' }, [['tokens', '输入与缓存'], ['output', '输出'], ['time', '耗时'], ['cost', '费用']].map(([key, label]) => h('button', { key, type: 'button', 'aria-pressed': metric === key, onClick: () => setMetric(key), disabled: key === 'cost' && !relay.matched }, label)))),
              h(Timeline, { steps: visibleSteps, markers: visibleMarkers, anomalies: scoped, metric, selected, onSelect: select, rangeControl })),
            h(Card, { title: step ? '请求 #' + (step.index + 1) : '请求详情' }, h(StepDetail, { step, markers: data.markers, currency: relay.currency }))),
          h(Card, { title: important.length ? '需要关注 ' + important.length + ' 处' : '选中范围内没有需要处理的问题', note: '请求 #' + (first + 1) + ' — #' + (last + 1) + ' · 最新在前。只显示范围内的现象，原因分析可能引用范围之前的背景。顶部汇总为全会话。' },
            important.length ? h('ul', { className: 'st-api-findings' }, important.map((item, i) => h(Finding, { key: i, item, active: selected !== null && (item.steps || []).includes(selected), onSelect: select, steps: data.steps }))) : h('p', { className: 'st-api-note' }, '选中范围内没有触发诊断规则的记录。'),
            expected.length ? h('details', { className: 'st-api-expected' }, h('summary', null, '预期内的变化 ' + expected.length + ' 处'), h('ul', { className: 'st-api-findings' }, expected.map((item, i) => h(Finding, { key: i, item, active: selected !== null && (item.steps || []).includes(selected), onSelect: select, steps: data.steps })))) : null,
            h('p', { className: 'st-api-note', style: { marginTop: 12 } }, '费用取每次请求的中转站实际扣费；当前模型价目和倍率调整不会重算历史记录。'))));
    }

    function SessionsView({ refresh }) {
      const [openId, setOpenId] = useState(null);
      return openId ? h(SessionDetail, { id: openId, refresh, onBack: () => setOpenId(null) }) : h(SessionList, { refresh, onOpen: setOpenId });
    }

    function InterfaceStatus({ overview, onRefresh, busy, config }) {
      return h(Card, { title: '接口状态' },
        h('div', { className: 'st-api-toolbar' }, h('span', { className: 'st-api-muted st-api-small' }, '检查时间：' + dateTime(overview && overview.checkedAt)), h(Button, { onClick: onRefresh, disabled: !config || !config.configured || busy }, busy ? '正在检查…' : '重新检查接口')),
        h(Table, { headers: ['接口', '状态', '说明'], rows: Object.entries(RESULT_NAMES).map(([key, label]) => { const result = overview && overview.results && overview.results[key]; return [label, result ? h(Badge, { good: result.ok, error: !result.ok && Number(result.status) !== 403 }, (result.ok ? '正常' : '受限 / 失败') + ' · ' + valueText(result.status)) : '未检查', result && !result.ok ? result.code === 'AUTH_SESSION_REQUIRED' ? '需要站点浏览器登录会话' : resultMessage(result, label) : '—']; }) }));
    }

    function Settings({ config, configBusy, configError, onReload, onChanged }) {
      const [token, setToken] = useState('');
      const [message, setMessage] = useState(null);
      const writeChannel = useChannel();
      const alive = useRef(true);
      useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
      const save = async (event) => {
        event.preventDefault();
        if (!token.trim() || writeChannel.state.busy) return;
        const input = token.trim();
        setToken(''); setMessage(null);
        const result = await writeChannel.run('config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: input }) });
        if (!alive.current) return;
        if (result && result.configured) { setMessage({ text: '本地凭据已保存。' }); onChanged(result); }
        else setMessage({ error: true, text: '保存未完成。' });
      };
      const clear = async () => {
        setToken(''); setMessage(null);
        const result = await writeChannel.run('config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'clear' }) });
        if (!alive.current) return;
        if (result && result.configured === false) { setMessage({ text: '已清除 DSH 本地凭据。' }); onChanged(result); }
        else setMessage({ error: true, text: '本地凭据清除失败，请稍后重试。' });
      };
      return h(Fragment, null,
        h(Card, { title: '本地连接设置' },
          configError ? h(Alert, { error: true }, configError, h(Button, { onClick: onReload, disabled: configBusy }, '重新读取配置')) : null,
          h('dl', { className: 'st-api-kv' }, h('dt', null, '站点'), h('dd', null, valueText(config && config.baseUrl)), h('dt', null, '连接状态'), h('dd', null, configBusy ? '正在读取配置…' : h(Badge, { good: config && config.configured }, config && config.configured ? '已配置' : '尚未配置'))),
          h('form', { className: 'st-api-form', onSubmit: save }, h('label', { className: 'st-api-field' }, config && config.configured ? '替换本地访问令牌' : '设置本地访问令牌', h('input', { className: 'st-api-control st-api-input', type: 'password', value: token, onChange: (event) => setToken(event.target.value), autoComplete: 'off', spellCheck: false, placeholder: config && config.configured ? '已保存的令牌不会回显' : '仅在此输入框内临时保存', disabled: writeChannel.state.busy, 'aria-label': '本地访问令牌' })), h('div', { className: 'st-api-inline' }, h('button', { className: 'st-api-button st-api-button-primary', type: 'submit', disabled: !token.trim() || writeChannel.state.busy }, writeChannel.state.busy ? '处理中…' : '保存令牌'), config && config.configured ? h(Button, { danger: true, disabled: writeChannel.state.busy, onClick: clear }, '清除本地凭据') : null)),
          writeChannel.state.error ? h(Alert, { error: true }, writeChannel.state.error) : null,
          message ? h('p', { className: 'st-api-form-message' + (message.error ? ' st-api-form-error' : ''), role: message.error ? 'alert' : 'status' }, message.text) : null,
          null));
    }

    function createPanel(ctx) {
      return function Panel({ configOnly = false } = {}) {
        const rootRef = useRef(null);
        const visible = usePanelVisibility(rootRef);
        const configChannel = useChannel();
        const overviewChannel = useChannel();
        const [configOverride, setConfigOverride] = useState(null);
        const [tab, setTab] = useState(configOnly ? 'settings' : 'overview');
        const [days, setDays] = useState(7);
        const [refresh, setRefresh] = useState(0);
        const [auto, setAuto] = useState(false);
        const config = configOverride || configChannel.state.data;
        const configured = Boolean(config && config.configured);
        const latest = useRef({ busy: false, configured: false, visible: false });
        latest.current = { busy: overviewChannel.state.busy, configured, visible };
        const reloadConfig = useCallback(() => { configChannel.run('config').then((result) => { if (result) setConfigOverride(result); }); }, [configChannel.run]);
        useEffect(() => { reloadConfig(); }, []);
        useEffect(() => {
          if (!configured) { overviewChannel.cancel(); return; }
          overviewChannel.run('overview?days=' + days + (refresh ? '&force=1' : ''), {}, String(days));
        }, [configured, days, refresh]);
        useEffect(() => {
          if (!auto || configOnly || !visible || !configured) return undefined;
          const timer = setInterval(() => { const state = latest.current; if (state.configured && state.visible && !state.busy) setRefresh((old) => old + 1); }, 60000);
          return () => clearInterval(timer);
        }, [auto, configOnly, visible, configured]);
        const onChanged = (next) => { configChannel.cancel(); setConfigOverride(next); overviewChannel.cancel(); if (next.configured) setRefresh((old) => old + 1); if (balanceSink) balanceSink(null); };
        const overview = configured && overviewChannel.state.dataTag === String(days) ? overviewChannel.state.data : null;
        const summary = overview && overview.summary || {};
        useEffect(() => { if (overview && balanceSink) balanceSink(overview.summary); }, [overview]);
        const profile = dataOf(overview, 'profile') || {};
        const failures = overview && overview.results ? Object.entries(overview.results).filter(([, result]) => result && !result.ok) : [];
        const refreshNow = () => setRefresh((old) => old + 1);
        let content;
        const settings = h(Settings, { config, configBusy: configChannel.state.busy, configError: configChannel.state.error, onReload: reloadConfig, onChanged });
        if (configOnly || tab === 'settings') content = settings;
        else if (tab === 'status') content = h(InterfaceStatus, { overview, onRefresh: refreshNow, busy: overviewChannel.state.busy, config });
        else if (tab === 'sessions') content = h(Fragment, null, config && !configured ? h(Alert, null, '仅显示本地会话记录。', h(Button, { onClick: () => setTab('settings') }, '去设置')) : null, h(SessionsView, { refresh }));
        else if (!config && configChannel.state.busy) content = h(Empty, { title: '正在读取本地连接配置…' });
        else if (!configured) content = h(Empty, { title: '先连接 ST API 账户', action: h(Fragment, null, h(Button, { primary: true, onClick: () => setTab('settings') }, '打开本地设置'), ' ', h(Button,{onClick:()=>setTab('sessions')},'查看本地会话')) });
        else if (tab === 'overview') content = h(Overview, { overview, busy: overviewChannel.state.busy, onTab: setTab });
        else if (tab === 'pricing') content = h(Pricing, { overview });
        else if (tab === 'tokens' || tab === 'logs') content = h(PagedView, { key: tab === 'tokens' ? tab : tab + '-' + days, kind: tab, days, refresh, initial: overview && overview.results && overview.results[tab === 'tokens' ? 'api_token_metadata' : 'usage_logs'], summary });
        else content = h(Fragment, null, h(Subscription, { overview }), h(PagedView, { key: 'topups-' + days, kind: 'topups', days, refresh, initial: overview && overview.results && overview.results.topups, summary }));
        return h('div', { className: 'st-api-root' + (configOnly ? ' st-api-config-wrap' : ''), ref: rootRef }, h('div', { className: 'st-api-wrap' },
          !configOnly ? h('header', {className:'st-api-header'},
            h('h1',{className:'st-api-heading'},h(Icon),'ST API',h('span',{className:'st-api-account'},[profile.display_name || profile.username,profile.group].filter(Boolean).join(' · '))),
            h('div',{className:'st-api-actions'},
              configured ? h('label',{className:'st-api-check'},h('input',{type:'checkbox',checked:auto,onChange:e=>setAuto(e.target.checked)}),'自动刷新 · 60s') : null,
              tab !== 'status' && tab !== 'settings' ? h(Button,{onClick:refreshNow, disabled:(!configured && tab!=='sessions') || overviewChannel.state.busy},overviewChannel.state.busy?'更新中…':'刷新') : null,
              h(Button,{onClick:()=>ctx.layout.selectPanel(null)},'返回会话'))) : null,
          configOnly ? content : h('div',{className:'st-api-layout'},
            h('div',{className:'st-api-tabs',role:'tablist','aria-label':'ST API 功能'},TABS.map(([key,label],i)=>
              h('button',{type:'button',className:'st-api-tab',role:'tab',key,id:'st-api-tab-'+key,'aria-selected':tab===key,'aria-controls':'st-api-content',
                'data-issue':key==='status' && failures.length>0, title:key==='status' && failures.length ? failures.length+' 个接口受限或暂不可用' : undefined,
                tabIndex:tab===key?0:-1,onClick:()=>setTab(key),onKeyDown:event=>{
                  const n=TABS.length;
                  const next=({ArrowDown:(i+1)%n,ArrowRight:(i+1)%n,ArrowUp:(i+n-1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1})[event.key];
                  if(Number.isInteger(next)){event.preventDefault();setTab(TABS[next][0]);event.currentTarget.parentElement.children[next].focus();}
                }},h('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':true},h('path',{d:NAV_ART[key]})),label))),
            h('div',{id:'st-api-content',role:'tabpanel','aria-labelledby':'st-api-tab-'+tab},
              configured && (tab==='overview'||tab==='logs') ? h('div',{className:'st-api-pagebar'},h('h2',null,tab==='overview'?'账户概览':'请求日志'),
                h('select',{className:'st-api-control',value:days,onChange:e=>setDays(Number(e.target.value)),'aria-label':'用量日期范围'},[1,7,30].map(n=>h('option',{value:n,key:n},'最近 '+n+' 天')))) : null,
              configChannel.state.error && tab !== 'settings' ? h(Alert,{error:true},configChannel.state.error,h(Button,{onClick:reloadConfig},'重试配置')) : null,
              configured && overviewChannel.state.error && tab !== 'settings' ? h(Alert,{error:true},overviewChannel.state.error,h(Button,{onClick:refreshNow,disabled:overviewChannel.state.busy},'重试')) : null,
              content))));
      };
    }

    return {
      inject: ['slots', 'layout'],
      apply(ctx) {
        const Panel = createPanel(ctx);
        // One balance store shared by every rendered button; the panel's refresh pushes into it too.
        const balanceStore = { value: null, listeners: new Set(), timer: null, inFlight: null, lastFetch: 0 };
        const publish = (value) => { balanceStore.value = value; balanceStore.listeners.forEach((fn) => fn(value)); };
        balanceStore.fetch = (force) => {
          if (balanceStore.inFlight) return balanceStore.inFlight;
          balanceStore.lastFetch = Date.now();
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 30000);
          balanceStore.inFlight = requestJson('balance' + (force ? '?force=1' : ''), {}, controller.signal)
            .then((result) => publish(result && result.ok ? { ok: true, ...result.data } : { ok: false, code: result && result.code }))
            .catch(() => { if (!balanceStore.value || !balanceStore.value.ok) publish({ ok: false, code: 'NETWORK' }); })
            .finally(() => { clearTimeout(timer); balanceStore.inFlight = null; });
          return balanceStore.inFlight;
        };
        balanceSink = (summary) => { if (summary && finite(summary.balance)) publish({ ok: true, balance: Number(summary.balance), currency: summary.currency, checkedAt: new Date().toISOString() }); else balanceStore.fetch(true); };
        const BALANCE_LOW = 5;
        function SidebarEntry({ wide = false } = {}) {
          const [balance, setBalance] = useState(balanceStore.value);
          useEffect(() => {
            balanceStore.listeners.add(setBalance);
            if (!balanceStore.value || Date.now() - balanceStore.lastFetch > 60000) balanceStore.fetch(false);
            return () => { balanceStore.listeners.delete(setBalance); };
          }, []);
          const known = balance && balance.ok && finite(balance.balance);
          const low = known && balance.balance < BALANCE_LOW;
          const amount = known ? (balance.currency === 'USD' ? '$' : balance.currency === 'CNY' || !balance.currency ? '¥' : '') + Number(balance.balance).toLocaleString('zh-CN', balance.balance >= 1000 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : null;
          const title = known ? 'ST API 余额 ' + money(balance.balance, balance.currency) + (low ? '（余额偏低）' : '') + ' · ' + dateTime(balance.checkedAt) + ' 更新' : balance && balance.code === 'TOKEN_NOT_CONFIGURED' ? 'ST API · 尚未设置访问令牌' : 'ST API 账户与用量';
          return h('button', { type: 'button', className: 'st-api-sidebar' + (known ? ' st-api-sidebar-balance' : wide ? ' st-api-sidebar-wide' : '') + (low ? ' st-api-sidebar-low' : ''), title, 'aria-label': '打开 ST API 面板' + (known ? '，余额 ' + amount : ''), onClick: () => ctx.layout.selectPanel('st-api-panel') },
            h(Icon, { sidebar: true }),
            known ? h('span', { className: 'st-api-sidebar-money' }, amount) : wide ? h('span', { className: 'st-api-sidebar-label' }, 'ST API') : null);
        }
        ctx.effect(() => {
          const interval = setInterval(() => { if (document.visibilityState !== 'hidden' && balanceStore.listeners.size) balanceStore.fetch(false); }, 5 * 60000);
          const onVisible = () => { if (document.visibilityState !== 'hidden' && balanceStore.listeners.size && Date.now() - balanceStore.lastFetch > 5 * 60000) balanceStore.fetch(false); };
          document.addEventListener('visibilitychange', onVisible);
          return () => { clearInterval(interval); document.removeEventListener('visibilitychange', onVisible); balanceSink = null; };
        });
        function InputDiagnosticButton(props = {}) {
          let conversation = null;
          if (typeof props.useConversation === 'function') {
            try { conversation = props.useConversation((state) => state); } catch { conversation = null; }
          }
          const [request, setRequest] = useState(sessionOpenRequest);
          useEffect(() => {
            sessionOpenListeners.add(setRequest);
            return () => sessionOpenListeners.delete(setRequest);
          }, []);
          const sessionId = sessionIdFromConversation(conversation) || (typeof props.sessionId === 'string' ? props.sessionId : '');
          const expanded = Boolean(sessionId && request && request.id === sessionId);
          const toggle = () => {
            if (!sessionId) return;
            if (sessionOpenRequest && sessionOpenRequest.id === sessionId) closeSessionDiagnostics();
            else openSessionDiagnostics(sessionId);
          };
          return h('button', { type: 'button', className: 'st-api-input-diagnostic', title: sessionId ? (expanded ? '点击关闭当前会话诊断' : '点击查看当前会话的用量、缓存、耗时和问题') : '当前会话尚未建立；发送一条消息后即可查看', 'aria-label': '诊断当前会话', 'aria-expanded': expanded, 'aria-pressed': expanded, disabled: !sessionId, onClick: toggle },
            h('span', { className: 'st-api-input-diagnostic-dot', 'aria-hidden': true }),
            '会话诊断');
        }
        function DiagnosticOverlay(props = {}) {
          const [request, setRequest] = useState(sessionOpenRequest);
          const [refresh, setRefresh] = useState(0);
          let conversation = null;
          if (typeof props.useConversation === 'function') {
            try { conversation = props.useConversation((state) => state); } catch { conversation = null; }
          }
          const currentId = sessionIdFromConversation(conversation) || (typeof props.sessionId === 'string' ? props.sessionId : '');
          useEffect(() => {
            const listener = (next) => setRequest(next);
            sessionOpenListeners.add(listener);
            return () => sessionOpenListeners.delete(listener);
          }, []);
          if (!request || !request.id || (currentId && currentId !== request.id)) return null;
          return h('section', { className: 'st-api-root st-api-diagnostic-overlay', role: 'dialog', 'aria-modal': false, 'aria-label': '当前会话诊断', onKeyDown: (event) => { if (event.key === 'Escape') { event.stopPropagation(); closeSessionDiagnostics(); } } },
            h('div', { className: 'st-api-diagnostic-head' }, h('h2', { className: 'st-api-diagnostic-title' }, '当前会话 · 用量诊断'), h('div', { className: 'st-api-inline' }, h('button', { type: 'button', className: 'st-api-diagnostic-close', onClick: () => setRefresh((value) => value + 1) }, '刷新诊断'), h('button', { type: 'button', className: 'st-api-diagnostic-close', onClick: closeSessionDiagnostics, 'aria-label': '关闭会话诊断' }, '关闭'))),
            h('div', { className: 'st-api-diagnostic-body' }, h(SessionDetail, { key: request.nonce, id: request.id, refresh, onBack: null })));
        }
        function ConfigEntry() { return h(Panel, { configOnly: true }); }
        ctx.effect(() => {
          const style = document.createElement('style');
          style.dataset.stApiPanel = 'true';
          style.textContent = CSS;
          document.head.appendChild(style);
          return () => style.remove();
        });
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({ name: 'sidebar.footer.action', id: 'st-api-panel', order: 75, label: 'ST API' }, SidebarEntry));
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'st-api-panel' }, Panel));
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({ name: 'plugins.bundle.config', key: 'dsh-st-api-panel' }, ConfigEntry));
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({ name: 'conversation.input.left', id: 'st-api-session-diagnostic', order: 76, label: '会话诊断' }, InputDiagnosticButton));
        ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({ name: 'conversation.input.overlay', id: 'st-api-session-diagnostic-overlay', order: 76, label: '当前会话诊断' }, DiagnosticOverlay));
      }
    };
  }
});
