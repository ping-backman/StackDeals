```javascript
/**
 * ============================================================================
 * STACKDEALS EMBEDDABLE WIDGET — v2.3
 * ============================================================================
 * Self-contained. Injects scoped CSS (.sd-*), loads Turnstile + Google Identity
 * Services on demand, and manages signup -> verify -> dashboard.
 * Pairs with worker.js v2.8. No build step, no dependencies.
 *
 * MOUNT
 *   <div id="stackdeals-widget" data-sitekey="0x4AAA..." data-api-base="/api"></div>
 *   <script src="/widget.js" defer></script>
 *
 * OPTIONAL CONFIG (before this script)
 *   window.StackDealsConfig = {
 *     apiBase : '/api',                       // or 'https://getstackdeals.xyz/api'
 *     siteKey : '0x4AAAAAAGFNBZrXJTf5C2J5',   // Turnstile site key
 *     homeUrl : 'https://getstackdeals.xyz',  // referral link base
 *     oneTap  : true,                         // Google One Tap on signup view
 *     pollMs  : 45000                         // idle refresh interval
 *   };
 *
 * ----------------------------------------------------------------------------
 * FIXES vs v2.2
 *   .sd-hidden was used but never defined -> notification panel now closes.
 *   Stale tab: refresh on focus + background poll + 3-min fast poll after an
 *     offerwall click, so credits appear without a manual reload.
 *   Every point value comes from /api/me "rates". Nothing hardcoded.
 *   Offerwall entry respects flags.offerwall (kill switch now actually works).
 *   Handles needs_auth (worker no longer hands out sessions for known emails).
 *   Handles ?login= one-time magic links alongside ?verify=.
 *   Consent split: required rules box + OPTIONAL marketing box.
 *   Turnstile widget is properly removed before re-render (no leaked iframes).
 *   Single delegated event layer + single clock/poll loop (no duplicate binds).
 *   Nonce is re-issued after any failed Google attempt.
 *
 * SECURITY
 *   All user/server strings pass through esc(). Avatar URLs must be http(s).
 *   Sessions live in localStorage under sd_session and are never logged.
 * ============================================================================
 */
(function () {
  'use strict';

  if (window.__sdWidgetLoaded) return;
  window.__sdWidgetLoaded = true;

  var rootEl = document.getElementById('stackdeals-widget');
  if (!rootEl) return;

  /* ------------------------------------------------------------------ CONFIG */
  var cfg = Object.assign({
    apiBase: '/api',
    siteKey: '0x4AAAAAAGFNBZrXJTf5C2J5',
    homeUrl: 'https://getstackdeals.xyz',
    oneTap: true,
    pollMs: 45000
  }, window.StackDealsConfig || {});

  if (rootEl.dataset.sitekey) cfg.siteKey = rootEl.dataset.sitekey;
  if (rootEl.dataset.apiBase) cfg.apiBase = rootEl.dataset.apiBase.replace(/\/$/, '');
  cfg.pollMs = Math.max(15000, Number(cfg.pollMs) || 45000);

  var REDUCED = false;
  try { REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* ----------------------------------------------------- SCOPED CSS INJECTION */
  var WIDGET_CSS = [
    '.sd-widget{--sd-ink:#0b1020;--sd-indigo:#4f46e5;--sd-violet:#7c3aed;--sd-blue:#2563eb;--sd-amber:#f59e0b;--sd-emerald:#10b981;--sd-rose:#ef4444;--sd-line:#e2e8f0;--sd-slate:#64748b;--sd-body:#475569;position:relative;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#0f172a;max-width:560px;margin:0 auto;background:#fff;border:1px solid var(--sd-line);border-radius:18px;padding:0;overflow:hidden;box-shadow:0 10px 30px -12px rgba(15,23,42,.18),0 2px 6px -2px rgba(15,23,42,.06)}',
    '.sd-widget *{box-sizing:border-box;margin:0;padding:0}',
    '.sd-widget .sd-hidden{display:none !important}',
    '.sd-widget .sd-band{position:relative;padding:20px 22px 22px;background:linear-gradient(135deg,#4f46e5 0%,#7c3aed 52%,#2563eb 100%);color:#fff;isolation:isolate}',
    '.sd-widget .sd-band::before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(120% 90% at 88% -10%,rgba(255,255,255,.34),transparent 62%),radial-gradient(80% 70% at 6% 108%,rgba(245,158,11,.30),transparent 60%)}',
    '.sd-widget .sd-band::after{content:"";position:absolute;inset:0;z-index:-1;opacity:.16;background-image:radial-gradient(rgba(255,255,255,.9) 1px,transparent 1px);background-size:14px 14px}',
    '.sd-widget .sd-notch{position:relative;height:20px;background:#fff}',
    '.sd-widget .sd-notch::before{content:"";position:absolute;left:14px;right:14px;top:9px;border-top:2px dashed #dbe3ef}',
    '.sd-widget .sd-notch i{position:absolute;top:0;width:20px;height:20px;border-radius:50%;background:#f1f5f9;box-shadow:inset 0 0 0 1px var(--sd-line)}',
    '.sd-widget .sd-notch i:first-child{left:-10px}',
    '.sd-widget .sd-notch i:last-child{right:-10px}',
    '.sd-widget .sd-body{padding:6px 22px 22px}',
    '.sd-widget h2{font-size:21px;font-weight:800;letter-spacing:-.2px;line-height:1.2;color:#fff}',
    '.sd-widget h3{font-size:13px;font-weight:800;margin:18px 0 9px;color:#0f172a;text-transform:uppercase;letter-spacing:.7px}',
    '.sd-widget p{font-size:14px;color:var(--sd-body);line-height:1.55;margin-bottom:12px}',
    '.sd-widget .sd-muted{color:var(--sd-slate);font-size:12.5px}',
    '.sd-widget .sd-kicker{display:inline-flex;align-items:center;gap:7px;font-size:10.5px;font-weight:800;letter-spacing:1.1px;text-transform:uppercase;color:rgba(255,255,255,.92);margin-bottom:9px}',
    '.sd-widget .sd-dot{width:7px;height:7px;border-radius:50%;background:#4ade80;box-shadow:0 0 0 0 rgba(74,222,128,.75);animation:sd-pulse 2s infinite}',
    '@keyframes sd-pulse{70%{box-shadow:0 0 0 8px rgba(74,222,128,0)}100%{box-shadow:0 0 0 0 rgba(74,222,128,0)}}',
    '.sd-widget .sd-prize{font-size:13.5px;color:rgba(255,255,255,.94);line-height:1.45;margin:8px 0 0;font-weight:500}',
    '.sd-widget .sd-chip{display:inline-flex;align-items:center;gap:6px;margin-top:12px;padding:6px 11px;border-radius:99px;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.28);font-size:12px;font-weight:700;color:#fff;backdrop-filter:blur(4px)}',
    '.sd-widget .sd-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}',
    '.sd-widget .sd-user{display:flex;align-items:center;gap:11px;min-width:0}',
    '.sd-widget .sd-avatar{width:40px;height:40px;border-radius:50%;object-fit:cover;flex:0 0 auto;border:2px solid rgba(255,255,255,.55);background:rgba(255,255,255,.2)}',
    '.sd-widget .sd-avatar-fb{display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:800;color:#fff}',
    '.sd-widget .sd-hero{display:flex;align-items:flex-end;gap:10px;margin-top:16px}',
    '.sd-widget .sd-hero-val{font-size:40px;font-weight:900;line-height:.95;letter-spacing:-1.5px;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.18);font-variant-numeric:tabular-nums}',
    '.sd-widget .sd-hero-lbl{font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:rgba(255,255,255,.86);padding-bottom:5px}',
    '.sd-widget .sd-bell{position:relative;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.3);border-radius:11px;padding:8px 11px;font-size:16px;line-height:1;cursor:pointer;color:#fff;flex:0 0 auto;transition:background .18s,transform .18s}',
    '.sd-widget .sd-bell:hover{background:rgba(255,255,255,.28)}',
    '.sd-widget .sd-bell:active{transform:scale(.94)}',
    '.sd-widget .sd-bell-ring{animation:sd-ring .7s ease}',
    '@keyframes sd-ring{0%,100%{transform:rotate(0)}20%{transform:rotate(-14deg)}40%{transform:rotate(11deg)}60%{transform:rotate(-7deg)}80%{transform:rotate(4deg)}}',
    '.sd-widget .sd-bell-badge{position:absolute;top:-6px;right:-6px;background:var(--sd-rose);color:#fff;font-size:10px;font-weight:800;border-radius:99px;padding:2px 6px;border:2px solid #6d28d9}',
    '.sd-widget label{display:block;font-size:12.5px;font-weight:700;color:#334155;margin-bottom:6px}',
    '.sd-widget input[type="email"]{width:100%;padding:12px 13px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:15px;outline:none;transition:border .18s,box-shadow .18s;background:#fff;color:#0f172a}',
    '.sd-widget input[type="email"]:focus{border-color:var(--sd-blue);box-shadow:0 0 0 3px rgba(37,99,235,.14)}',
    '.sd-widget .sd-check{display:flex;align-items:flex-start;gap:9px;margin:0 0 10px;font-size:12.5px;color:var(--sd-body);font-weight:400;line-height:1.5;cursor:pointer}',
    '.sd-widget .sd-check input{margin-top:2px;accent-color:var(--sd-indigo);flex:0 0 auto;width:16px;height:16px;cursor:pointer}',
    '.sd-widget .sd-check a{color:var(--sd-blue);text-decoration:underline}',
    '.sd-widget .sd-consent-box{background:#f8fafc;border:1px solid var(--sd-line);border-radius:12px;padding:12px 13px 4px;margin-bottom:14px}',
    '.sd-widget .sd-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:13px;border:none;border-radius:10px;font-size:15px;font-weight:700;cursor:pointer;transition:transform .12s,background .18s,box-shadow .18s;text-decoration:none;font-family:inherit}',
    '.sd-widget .sd-btn:active{transform:translateY(1px)}',
    '.sd-widget .sd-btn-primary{background:linear-gradient(135deg,#4f46e5,#2563eb);color:#fff;box-shadow:0 6px 16px -8px rgba(37,99,235,.9)}',
    '.sd-widget .sd-btn-primary:hover{box-shadow:0 10px 22px -10px rgba(37,99,235,1)}',
    '.sd-widget .sd-btn-primary:disabled{background:#94a3b8;box-shadow:none;cursor:not-allowed;transform:none}',
    '.sd-widget .sd-btn-success{background:var(--sd-emerald);color:#fff}',
    '.sd-widget .sd-btn-success:hover{background:#059669}',
    '.sd-widget .sd-btn-ghost{background:#f1f5f9;color:#0f172a;border:1px solid var(--sd-line)}',
    '.sd-widget .sd-btn-ghost:hover{background:#e8eef6}',
    '.sd-widget .sd-msg{padding:11px 13px;border-radius:10px;font-size:13.5px;margin-bottom:14px;line-height:1.5}',
    '.sd-widget .sd-msg-ok{background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}',
    '.sd-widget .sd-msg-err{background:#fef2f2;color:#991b1b;border:1px solid #fecaca}',
    '.sd-widget .sd-msg-warn{background:#fffbeb;color:#92400e;border:1px solid #fde68a}',
    '.sd-widget .sd-google-wrap{position:relative;min-height:44px;margin-bottom:2px}',
    '.sd-widget .sd-google{display:flex;justify-content:center;min-height:44px}',
    '.sd-widget .sd-google-busy{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:9px;background:rgba(255,255,255,.92);border-radius:99px;font-size:13px;font-weight:700;color:var(--sd-slate)}',
    '.sd-widget .sd-divider{display:flex;align-items:center;gap:11px;margin:15px 0;color:#94a3b8;font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:1px}',
    '.sd-widget .sd-divider::before,.sd-widget .sd-divider::after{content:"";flex:1;height:1px;background:var(--sd-line)}',
    '.sd-widget .sd-mini{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:4px}',
    '.sd-widget .sd-mini-card{background:#f8fafc;border:1px solid var(--sd-line);border-radius:12px;padding:12px 13px}',
    '.sd-widget .sd-mini-val{font-size:22px;font-weight:800;color:#0f172a;line-height:1.1;font-variant-numeric:tabular-nums}',
    '.sd-widget .sd-mini-lbl{font-size:10.5px;color:var(--sd-slate);font-weight:700;text-transform:uppercase;letter-spacing:.6px;margin-top:3px}',
    '.sd-widget .sd-ref{display:flex;gap:8px;margin-bottom:9px}',
    '.sd-widget .sd-ref input{flex:1;min-width:0;padding:10px 11px;background:#f8fafc;border:1px solid var(--sd-line);border-radius:9px;font-size:12.5px;color:var(--sd-body);font-family:ui-monospace,SFMono-Regular,Menlo,monospace}',
    '.sd-widget .sd-ref button{width:auto;padding:10px 15px;flex:0 0 auto;font-size:13px}',
    '.sd-widget .sd-tasks{display:flex;flex-direction:column;gap:9px}',
    '.sd-widget .sd-task{display:flex;justify-content:space-between;align-items:center;padding:13px;background:#fff;border:1px solid var(--sd-line);border-radius:12px;gap:11px;transition:border-color .18s,box-shadow .18s}',
    '.sd-widget .sd-task:hover{border-color:#c7d2fe;box-shadow:0 4px 14px -10px rgba(79,70,229,.8)}',
    '.sd-widget .sd-task-info{display:flex;flex-direction:column;min-width:0}',
    '.sd-widget .sd-task-title{font-size:14px;font-weight:700;color:#0f172a}',
    '.sd-widget .sd-task-desc{font-size:12px;color:var(--sd-slate);margin-top:2px;line-height:1.4}',
    '.sd-widget .sd-task button{width:auto;flex:0 0 auto;padding:9px 15px;font-size:13px;border-radius:9px}',
    '.sd-widget .sd-badge-done{background:#dcfce7;color:#166534;padding:7px 13px;border-radius:99px;font-size:12px;font-weight:800;white-space:nowrap;flex:0 0 auto}',
    '.sd-widget .sd-badge-off{background:#f1f5f9;color:var(--sd-slate);padding:7px 13px;border-radius:99px;font-size:12px;font-weight:800;white-space:nowrap;flex:0 0 auto}',
    '.sd-widget .sd-spinner{width:20px;height:20px;border:3px solid #e2e8f0;border-top-color:var(--sd-indigo);border-radius:50%;animation:sd-spin .9s linear infinite;margin:26px auto}',
    '.sd-widget .sd-spinner-sm{width:15px;height:15px;border-width:2px;margin:0}',
    '.sd-widget .sd-spinner-light{border-color:rgba(255,255,255,.35);border-top-color:#fff}',
    '@keyframes sd-spin{to{transform:rotate(360deg)}}',
    '.sd-widget .sd-notifs{background:#f8fafc;border:1px solid var(--sd-line);border-radius:12px;margin:0 0 6px;max-height:236px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#c7d2fe #eef2f7}',
    '.sd-widget .sd-notifs::-webkit-scrollbar{width:9px}',
    '.sd-widget .sd-notifs::-webkit-scrollbar-track{background:#eef2f7;border-radius:99px}',
    '.sd-widget .sd-notifs::-webkit-scrollbar-thumb{background:#c7d2fe;border-radius:99px;border:2px solid #eef2f7}',
    '.sd-widget .sd-notifs::-webkit-scrollbar-thumb:hover{background:var(--sd-indigo)}',
    '.sd-widget .sd-notif{padding:10px 13px;border-bottom:1px solid #eef2f7;font-size:12.8px;color:#334155;line-height:1.5;display:flex;justify-content:space-between;gap:10px;align-items:flex-start}',
    '.sd-widget .sd-notif:last-child{border-bottom:none}',
    '.sd-widget .sd-notif-unread{background:#eff6ff}',
    '.sd-widget .sd-notif-time{color:#94a3b8;font-size:10.5px;white-space:nowrap;flex:0 0 auto;padding-top:2px}',
    '.sd-widget .sd-pill{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;text-align:left;background:linear-gradient(135deg,#eef2ff,#eff6ff);border:1px solid #c7d2fe;color:#3730a3;border-radius:11px;padding:10px 13px;font-size:12.8px;font-weight:700;cursor:pointer;margin:0 0 12px;font-family:inherit}',
    '.sd-widget .sd-pill:hover{border-color:var(--sd-indigo)}',
    '.sd-widget .sd-foot{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:16px;padding-top:13px;border-top:1px solid var(--sd-line);flex-wrap:wrap}',
    '.sd-widget .sd-link{background:none;border:none;color:var(--sd-slate);font-size:12px;cursor:pointer;text-decoration:underline;padding:0;font-weight:700;font-family:inherit}',
    '.sd-widget .sd-link:hover{color:var(--sd-blue)}',
    '.sd-widget .sd-legal{text-align:center;margin-top:15px;font-size:11.5px;color:#94a3b8;line-height:1.5}',
    '.sd-widget .sd-steps{margin:0 0 14px;padding-left:18px;color:var(--sd-body);font-size:13.5px;line-height:1.7}',
    '.sd-widget .sd-confetti{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5}',
    '.sd-widget .sd-confetti span{position:absolute;top:-14px;width:8px;height:13px;border-radius:2px;opacity:0;animation:sd-fall 1500ms cubic-bezier(.2,.6,.4,1) forwards}',
    '@keyframes sd-fall{0%{opacity:1;transform:translate3d(0,-20px,0) rotate(0)}100%{opacity:0;transform:translate3d(var(--dx),var(--dy),0) rotate(var(--rot))}}',
    '.sd-widget :focus-visible{outline:2px solid var(--sd-indigo);outline-offset:2px;border-radius:6px}',
    '.sd-toasts{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483000;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none;width:min(92vw,420px);font-family:system-ui,-apple-system,sans-serif}',
    '.sd-toast{pointer-events:auto;width:100%;padding:11px 15px;border-radius:11px;font-size:13.5px;font-weight:600;line-height:1.45;color:#fff;background:#0f172a;box-shadow:0 12px 28px -12px rgba(15,23,42,.7);opacity:0;transform:translateY(10px);transition:opacity .22s,transform .22s}',
    '.sd-toast.sd-in{opacity:1;transform:translateY(0)}',
    '.sd-toast-ok{background:linear-gradient(135deg,#059669,#10b981)}',
    '.sd-toast-err{background:linear-gradient(135deg,#b91c1c,#ef4444)}',
    '.sd-toast-gold{background:linear-gradient(135deg,#b45309,#f59e0b)}',
    '@media (max-width:480px){.sd-widget{border-radius:15px}.sd-widget .sd-band{padding:17px 16px 19px}.sd-widget .sd-body{padding:6px 16px 18px}.sd-widget h2{font-size:18.5px}.sd-widget .sd-hero-val{font-size:34px}.sd-widget .sd-mini-val{font-size:19px}.sd-widget .sd-task{padding:11px}.sd-widget .sd-ref button{padding:10px 12px}}',
    '@media (prefers-reduced-motion:reduce){.sd-widget *{animation-duration:.001ms !important;transition-duration:.001ms !important}}'
  ].join('\n');

  var styleEl = document.createElement('style');
  styleEl.textContent = WIDGET_CSS;
  document.head.appendChild(styleEl);

  /* ----------------------------------------------------------------- HELPERS */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function safeUrl(u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : ''; }
  function num(n) { var v = Number(n); return isFinite(v) ? v : 0; }
  function fmt(n) { return num(n).toLocaleString(); }

  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /** Defensive API helper — never throws, always returns an object. */
  async function api(path, opts) {
    var res;
    try {
      res = await fetch(cfg.apiBase + path, opts || {});
    } catch (e) {
      return { ok: false, error: 'Cannot reach the server. Check your connection and try again.', _network: true };
    }
    var text = '';
    try { text = await res.text(); } catch (e) { text = ''; }
    try {
      var data = JSON.parse(text);
      if (data && typeof data === 'object') return data;
      return { ok: false, error: 'Unexpected server response (HTTP ' + res.status + ').' };
    } catch (e) {
      return { ok: false, error: 'Server error (HTTP ' + res.status + '). Please try again in a few minutes.' };
    }
  }

  function copyText(text, btn) {
    var done = function () {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(function () { if (btn) btn.textContent = old; }, 1800);
    };
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); toast('Referral link copied.', 'ok'); }
      catch (e) { toast('Select the link and copy it manually.', 'err'); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(); toast('Referral link copied.', 'ok'); }).catch(fallback);
    } else { fallback(); }
  }

  function ago(ts) {
    var s = Math.max(0, Math.floor(Date.now() / 1000) - num(ts));
    if (s < 60) return 'now';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    if (s < 86400) return Math.floor(s / 3600) + 'h';
    return Math.floor(s / 86400) + 'd';
  }

  function currentRef() {
    var p = new URLSearchParams(window.location.search);
    return p.get('ref') || store.get('sd_ref') || '';
  }

  /* ------------------------------------------------------------------ TOASTS */
  var toastHost = null;
  function toast(msg, kind, ms) {
    if (!toastHost) {
      toastHost = document.createElement('div');
      toastHost.className = 'sd-toasts';
      toastHost.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastHost);
    }
    var el = document.createElement('div');
    el.className = 'sd-toast' + (kind ? ' sd-toast-' + kind : '');
    el.textContent = String(msg);
    toastHost.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('sd-in'); });
    setTimeout(function () {
      el.classList.remove('sd-in');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, Math.max(1600, num(ms) || 3200));
    while (toastHost.children.length > 3) toastHost.removeChild(toastHost.firstChild);
  }

  function showMsg(text, kind) {
    var box = $('#sd-msg');
    if (!box) return;
    box.className = 'sd-msg sd-msg-' + (kind || 'ok');
    box.textContent = text;
    box.classList.remove('sd-hidden');
  }
  function clearMsg() {
    var box = $('#sd-msg');
    if (box) { box.className = 'sd-msg sd-hidden'; box.textContent = ''; }
  }

  /* ------------------------------------------------------------------- STATE */
  rootEl.className = 'sd-widget';

  var state = {
    session: store.get('sd_session'),
    view: 'loading',
    me: null,
    today: null,
    rates: null,
    flags: { offerwall: true, google_auth: false },
    campaign: null,
    referrals: { total: 0, qualified: 0 },
    unread: 0,
    clockOffset: 0,
    turnstileId: null,
    verifyError: null,
    pending: null,
    notifsOpen: false,
    notifs: null,
    authConfig: null,
    pendingCredential: null,
    googleBusy: false,
    lastFetch: 0,
    fastUntil: 0,
    refreshing: false,
    celebrate: false,
    clockTimer: null,
    pollTimer: null
  };

  var DEFAULT_RATES = { checkin: 5, signup: 1, referral_verify: 10, referral_offer: 90, streak_bonus: 50, streak_days: 3 };
  function rates() { return state.rates || DEFAULT_RATES; }

  /* ------------------------------------------------------- RENDER ORCHESTRATION */
  function clearTurnstile() {
    if (state.turnstileId != null && window.turnstile && window.turnstile.remove) {
      try { window.turnstile.remove(state.turnstileId); } catch (e) {}
    }
    state.turnstileId = null;
  }

  function render() {
    clearTurnstile();
    rootEl.innerHTML = '';
    if (state.view === 'loading') return renderLoading();
    if (state.view === 'signup') return renderSignup();
    if (state.view === 'pending') return renderPending();
    if (state.view === 'dashboard') return renderDashboard();
  }

  function band(inner) {
    return '<div class="sd-band">' + inner + '</div><div class="sd-notch"><i></i><i></i></div>';
  }

  function countdownChip() {
    return '<span class="sd-chip" id="sd-countdown-wrap"><span aria-hidden="true">⏳</span><span id="sd-countdown">—</span></span>';
  }

  function renderLoading() {
    rootEl.innerHTML = '<div class="sd-body"><div class="sd-spinner"></div></div>';
  }

  /* ------------------------------------------------------------ VIEW: SIGNUP */
  function renderSignup() {
    var c = state.campaign;
    var title = c && c.title ? esc(c.title) : 'Enter the Giveaway';
    var prize = c && c.prize ? '<p class="sd-prize">🏆 ' + esc(c.prize) + '</p>' : '<p class="sd-prize">Free to enter. Stack entries every day.</p>';

    rootEl.innerHTML =
      band(
        '<div class="sd-kicker"><span class="sd-dot"></span>Live giveaway</div>' +
        '<h2>' + title + '</h2>' + prize + countdownChip()
      ) +
      '<div class="sd-body">' +
        '<div id="sd-msg" class="sd-msg sd-hidden"></div>' +
        (state.verifyError ? '<div class="sd-msg sd-msg-warn">' + esc(state.verifyError) + '</div>' : '') +
        '<form id="sd-form" novalidate>' +
          '<div class="sd-consent-box">' +
            '<label class="sd-check"><input type="checkbox" id="sd-rules">' +
              '<span>I agree to the <a href="/contest-rules.html" target="_blank" rel="noopener">Official Rules</a> and <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>. I am 18+ and a resident of the US, UK, or Canada.</span>' +
            '</label>' +
            '<label class="sd-check"><input type="checkbox" id="sd-consent">' +
              '<span>Email me the best deals &amp; giveaway news. <strong>Optional</strong> — unsubscribe any time.</span>' +
            '</label>' +
          '</div>' +
          '<div class="sd-google-wrap" id="sd-google-wrap">' +
            '<div id="sd-google" class="sd-google"></div>' +
            '<div id="sd-google-busy" class="sd-google-busy sd-hidden"><span class="sd-spinner sd-spinner-sm"></span>Signing you in…</div>' +
          '</div>' +
          '<div class="sd-divider" id="sd-divider">or use your email</div>' +
          '<label for="sd-email">Email address</label>' +
          '<input type="email" id="sd-email" required placeholder="you@example.com" autocomplete="email" inputmode="email">' +
          '<div id="sd-turnstile" style="margin:14px 0;min-height:65px"></div>' +
          '<button type="submit" id="sd-submit" class="sd-btn sd-btn-primary" disabled>Loading security check…</button>' +
        '</form>' +
        '<p class="sd-legal">No purchase necessary. Void where prohibited.<br>Entries are free and always will be.</p>' +
      '</div>';

    mountTurnstile();
    setupGoogle();
    updateCountdown();
  }

  function mountTurnstile() {
    var box = $('#sd-turnstile');
    if (!box) return;

    var ready = function () {
      var btn = $('#sd-submit');
      if (btn && btn.disabled) { btn.disabled = false; btn.textContent = 'Get My Entries'; }
    };
    var busy = function (label) {
      var btn = $('#sd-submit');
      if (btn) { btn.disabled = true; btn.textContent = label; }
    };
    var fail = function (text) {
      var b = $('#sd-turnstile');
      if (b) b.innerHTML = '<div class="sd-msg sd-msg-warn" style="margin:0">' + esc(text) + '</div>';
      var btn = $('#sd-submit');
      if (btn) { btn.disabled = false; btn.textContent = 'Try without the check'; }
    };

    var mount = function () {
      try {
        state.turnstileId = window.turnstile.render('#sd-turnstile', {
          sitekey: cfg.siteKey,
          callback: ready,
          'expired-callback': function () { busy('Check expired — complete it again'); },
          'error-callback': function () { fail('Security check failed to load. Refresh the page and try again.'); }
        });
      } catch (e) {
        fail('Security check unavailable. Refresh the page and try again.');
      }
    };

    if (window.turnstile && window.turnstile.render) { mount(); return; }
    if (window.__sdTurnstileLoading) {
      var wait = setInterval(function () {
        if (window.turnstile && window.turnstile.render) { clearInterval(wait); mount(); }
      }, 150);
      setTimeout(function () { clearInterval(wait); }, 9000);
      return;
    }
    window.__sdTurnstileLoading = true;
    var s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.defer = true;
    s.onload = function () { window.__sdTurnstileLoading = false; mount(); };
    s.onerror = function () { window.__sdTurnstileLoading = false; fail('Security check could not load. Check your connection and refresh.'); };
    document.head.appendChild(s);
  }

  /* ----------------------------------------------------------- VIEW: PENDING */
  function renderPending() {
    var p = state.pending || {};
    var isLogin = p.kind === 'login';
    var head = isLogin ? 'Sign-in link sent' : 'Check your inbox';
    var icon = isLogin ? '🔑' : '📬';

    rootEl.innerHTML =
      band(
        '<div class="sd-kicker"><span class="sd-dot"></span>One step left</div>' +
        '<h2>' + icon + ' ' + head + '</h2>' +
        '<p class="sd-prize">' + esc(p.email ? 'Sent to ' + p.email : 'Check the email address you used.') + '</p>'
      ) +
      '<div class="sd-body">' +
        '<div class="sd-msg sd-msg-ok">' + esc(p.message || 'We sent you a link. Open it to continue.') + '</div>' +
        '<ol class="sd-steps">' +
          '<li>Open the email from StackDeals.</li>' +
          '<li>Tap the button inside it.</li>' +
          '<li>Come back here — you\'ll be signed in automatically.</li>' +
        '</ol>' +
        '<p class="sd-muted">' + (isLogin
          ? 'The sign-in link works once and expires in 15 minutes.'
          : 'The confirmation link expires in 72 hours. Your +1 entry is reserved until then.') +
          ' Not there? Check spam or promotions.</p>' +
        '<button class="sd-btn sd-btn-ghost" data-act="refresh-status" style="margin-bottom:9px">I clicked it — check my status</button>' +
        '<button class="sd-btn sd-btn-ghost" data-act="back-signup">Use a different method</button>' +
        '<p class="sd-legal">Tip: <strong>Sign in with Google</strong> skips these emails entirely.</p>' +
      '</div>';
  }

  /* --------------------------------------------------------- VIEW: DASHBOARD */
  function renderDashboard() {
    var me = state.me || {};
    var today = state.today || {};
    var refs = state.referrals || { total: 0, qualified: 0 };
    var R = rates();
    var c = state.campaign;
    var cap = num(today.offer_daily_cap) || 10;
    var done = num(today.offers_completed);
    var left = Math.max(0, cap - done);
    var refUrl = cfg.homeUrl + '/?ref=' + encodeURIComponent(me.referral_code || '');
    var first = (me.name || '').trim().split(/\s+/)[0] || '';
    var avatar = safeUrl(me.avatar);
    var wallOn = state.flags.offerwall !== false;

    var avatarHtml = avatar
      ? '<img class="sd-avatar" src="' + esc(avatar) + '" alt="" referrerpolicy="no-referrer" onerror="this.style.display=\'none\'">'
      : '<div class="sd-avatar sd-avatar-fb">🎟️</div>';

    rootEl.innerHTML =
      band(
        '<div class="sd-head">' +
          '<div class="sd-user">' + avatarHtml +
            '<div style="min-width:0">' +
              '<h2>' + (first ? 'You\'re in, ' + esc(first) : 'You\'re entered!') + '</h2>' +
              '<p class="sd-prize" style="margin-top:3px">' + (c && c.title ? esc(c.title) : 'Active giveaway') + '</p>' +
            '</div>' +
          '</div>' +
          '<button class="sd-bell" data-act="bell" id="sd-bell" aria-label="Notifications" title="Notifications">🔔' +
            (state.unread > 0 ? '<span class="sd-bell-badge" id="sd-bell-badge">' + num(state.unread) + '</span>' : '') +
          '</button>' +
        '</div>' +
        '<div class="sd-hero"><span class="sd-hero-val" id="sd-points">' + fmt(me.points) + '</span><span class="sd-hero-lbl">Entries</span></div>' +
        countdownChip()
      ) +
      '<div class="sd-body">' +
        (state.unread > 0
          ? '<button class="sd-pill" data-act="bell" id="sd-pill"><span id="sd-pill-text">🔔 ' + num(state.unread) + ' new update' + (num(state.unread) === 1 ? '' : 's') + '</span><span aria-hidden="true">›</span></button>'
          : '<button class="sd-pill sd-hidden" data-act="bell" id="sd-pill"><span id="sd-pill-text"></span><span aria-hidden="true">›</span></button>') +
        '<div id="sd-notifs" class="sd-notifs sd-hidden"></div>' +
        '<div class="sd-mini">' +
          '<div class="sd-mini-card"><div class="sd-mini-val" id="sd-friends">' + fmt(refs.total) + '</div><div class="sd-mini-lbl">Friends joined</div></div>' +
          '<div class="sd-mini-card"><div class="sd-mini-val" id="sd-left">' + left + '</div><div class="sd-mini-lbl">Tasks left today</div></div>' +
        '</div>' +
        '<h3>Your referral link</h3>' +
        '<p class="sd-muted" style="margin-bottom:8px">+' + num(R.referral_verify) + ' entries when a friend joins · +' + num(R.referral_offer) + ' more when they finish their first task.</p>' +
        '<div class="sd-ref">' +
          '<input type="text" id="sd-ref-link" value="' + esc(refUrl) + '" readonly aria-label="Your referral link">' +
          '<button class="sd-btn sd-btn-primary" data-act="copy-ref">Copy</button>' +
          '<button class="sd-btn sd-btn-ghost" data-act="share-ref" id="sd-share-btn">Share</button>' +
        '</div>' +
        '<h3>Ways to earn</h3>' +
        '<div class="sd-tasks">' +
          '<div class="sd-task">' +
            '<div class="sd-task-info"><span class="sd-task-title">Daily check-in</span>' +
            '<span class="sd-task-desc">Come back every day to claim</span></div>' +
            '<span id="sd-checkin-slot">' + (today.checked_in
              ? '<span class="sd-badge-done">Claimed ✓</span>'
              : '<button class="sd-btn sd-btn-success" data-act="checkin">+' + num(R.checkin) + '</button>') + '</span>' +
          '</div>' +
          '<div class="sd-task">' +
            '<div class="sd-task-info"><span class="sd-task-title">Bonus tasks</span>' +
            '<span class="sd-task-desc" id="sd-offers-desc">' + offersDesc(left, cap, wallOn) + '</span></div>' +
            '<span id="sd-offerwall-slot">' + offerwallBtn(left, wallOn) + '</span>' +
          '</div>' +
          '<div class="sd-task">' +
            '<div class="sd-task-info"><span class="sd-task-title">Streak bonus</span>' +
            '<span class="sd-task-desc">Complete a task ' + num(R.streak_days) + ' days in a row for +' + num(R.streak_bonus) + ' entries</span></div>' +
            '<span class="sd-badge-off">Auto</span>' +
          '</div>' +
        '</div>' +
        '<div class="sd-foot">' +
          '<span class="sd-muted">🔒 Verified &amp; secure · credits land automatically</span>' +
          '<button class="sd-link" data-act="signout">Sign out</button>' +
        '</div>' +
      '</div>';

    if (state.notifsOpen && state.notifs) paintNotifs(state.notifs);
    updateCountdown();
    if (state.celebrate) { state.celebrate = false; celebrate(); }
  }

  function offersDesc(left, cap, wallOn) {
    if (!wallOn) return 'Paused for maintenance — your entries are safe';
    return left > 0 ? left + ' of ' + cap + ' left today · 60–90 sec each' : 'Daily limit reached — back tomorrow!';
  }
  function offerwallBtn(left, wallOn) {
    if (!wallOn) return '<span class="sd-badge-off">Paused</span>';
    return '<button class="sd-btn sd-btn-primary" data-act="offerwall" id="sd-offerwall-btn">' + (left > 0 ? 'Earn entries' : 'View') + '</button>';
  }

  /* --------------------------------------------------------- LIVE DOM PATCHING */
  function animateNumber(el, from, to) {
    if (!el) return;
    if (REDUCED || to === from) { el.textContent = fmt(to); return; }
    if (el._sdRaf) cancelAnimationFrame(el._sdRaf);
    var start = performance.now(), dur = 650;
    var step = function (t) {
      var k = Math.min(1, (t - start) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (k < 1) el._sdRaf = requestAnimationFrame(step); else el._sdRaf = null;
    };
    el._sdRaf = requestAnimationFrame(step);
  }

  function patchDashboard(prevPoints) {
    if (state.view !== 'dashboard') return;
    var me = state.me || {}, today = state.today || {}, refs = state.referrals || {};
    var R = rates();
    var cap = num(today.offer_daily_cap) || 10;
    var left = Math.max(0, cap - num(today.offers_completed));
    var wallOn = state.flags.offerwall !== false;

    var pts = $('#sd-points');
    if (pts) {
      var now = num(me.points);
      if (now !== prevPoints) {
        animateNumber(pts, prevPoints, now);
        if (now > prevPoints) toast('+' + fmt(now - prevPoints) + ' entries confirmed 🎉', 'gold');
      } else { pts.textContent = fmt(now); }
    }
    var fr = $('#sd-friends'); if (fr) fr.textContent = fmt(refs.total);
    var lf = $('#sd-left'); if (lf) lf.textContent = String(left);
    var od = $('#sd-offers-desc'); if (od) od.textContent = offersDesc(left, cap, wallOn);
    var os = $('#sd-offerwall-slot'); if (os) os.innerHTML = offerwallBtn(left, wallOn);

    var cs = $('#sd-checkin-slot');
    if (cs) {
      var want = today.checked_in ? 'done' : 'open';
      if (cs.getAttribute('data-state') !== want) {
        cs.setAttribute('data-state', want);
        cs.innerHTML = today.checked_in
          ? '<span class="sd-badge-done">Claimed ✓</span>'
          : '<button class="sd-btn sd-btn-success" data-act="checkin">+' + num(R.checkin) + '</button>';
      }
    }

    var bell = $('#sd-bell');
    if (bell) {
      var badge = $('#sd-bell-badge');
      if (state.unread > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'sd-bell-badge'; badge.id = 'sd-bell-badge';
          bell.appendChild(badge);
          if (!REDUCED) { bell.classList.add('sd-bell-ring'); setTimeout(function () { bell.classList.remove('sd-bell-ring'); }, 750); }
        }
        badge.textContent = String(num(state.unread));
      } else if (badge) { badge.parentNode.removeChild(badge); }
    }

    var pill = $('#sd-pill'), pillText = $('#sd-pill-text');
    if (pill && pillText) {
      if (state.unread > 0) {
        pillText.textContent = '🔔 ' + num(state.unread) + ' new update' + (num(state.unread) === 1 ? '' : 's');
        pill.classList.remove('sd-hidden');
      } else { pill.classList.add('sd-hidden'); }
    }
  }

  /* ------------------------------------------------------------- NOTIFICATIONS */
  function paintNotifs(list) {
    var box = $('#sd-notifs');
    if (!box) return;
    if (!list || !list.length) {
      box.innerHTML = '<div class="sd-notif"><span>No updates yet — complete a bonus task to get your first one.</span></div>';
    } else {
      box.innerHTML = list.map(function (n) {
        return '<div class="sd-notif' + (num(n.read) === 0 ? ' sd-notif-unread' : '') + '">' +
          '<span>' + esc(n.message) + '</span><span class="sd-notif-time">' + esc(ago(n.created_at)) + '</span></div>';
      }).join('');
    }
    box.classList.remove('sd-hidden');
    state.notifsOpen = true;
  }

  async function toggleNotifs() {
    var box = $('#sd-notifs');
    if (!box) return;
    if (state.notifsOpen) {
      box.classList.add('sd-hidden');
      state.notifsOpen = false;
      return;
    }
    box.innerHTML = '<div class="sd-notif"><span>Loading…</span></div>';
    box.classList.remove('sd-hidden');
    state.notifsOpen = true;

    var res = await api('/notifications?session=' + encodeURIComponent(state.session));
    if (!res || !res.ok) {
      box.innerHTML = '<div class="sd-notif"><span>' + esc((res && res.error) || 'Could not load updates.') + '</span></div>';
      return;
    }
    state.notifs = res.notifications || [];
    paintNotifs(state.notifs);

    if (state.unread > 0) {
      await api('/notifications/read', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session: state.session })
      });
      state.unread = 0;
      state.notifs = state.notifs.map(function (n) { n.read = 1; return n; });
      patchDashboard(num(state.me && state.me.points));
    }
  }

  /* ------------------------------------------------------------------ CONFETTI */
  function celebrate() {
    if (REDUCED) return;
    var layer = document.createElement('div');
    layer.className = 'sd-confetti';
    var colors = ['#4f46e5', '#7c3aed', '#2563eb', '#f59e0b', '#10b981', '#ef4444'];
    var h = rootEl.clientHeight || 400;
    for (var i = 0; i < 28; i++) {
      var s = document.createElement('span');
      s.style.left = (Math.random() * 100) + '%';
      s.style.background = colors[i % colors.length];
      s.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px');
      s.style.setProperty('--dy', (h + 40) + 'px');
      s.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      s.style.animationDelay = (Math.random() * 260) + 'ms';
      layer.appendChild(s);
    }
    rootEl.appendChild(layer);
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 2100);
  }

  /* ----------------------------------------------------------------- COUNTDOWN */
  function updateCountdown() {
    var el = $('#sd-countdown');
    var wrap = $('#sd-countdown-wrap');
    if (!el) return;
    var c = state.campaign;
    if (!c || !c.ends_at) { if (wrap) wrap.classList.add('sd-hidden'); return; }
    var nowS = Math.floor(Date.now() / 1000) + num(state.clockOffset);
    var left = num(c.ends_at) - nowS;
    if (left <= 0) { el.textContent = 'Draw closed'; return; }
    var d = Math.floor(left / 86400);
    var h = Math.floor((left % 86400) / 3600);
    var m = Math.floor((left % 3600) / 60);
    var s = left % 60;
    el.textContent = d > 0
      ? d + 'd ' + h + 'h ' + m + 'm left'
      : (h > 0 ? h + 'h ' + m + 'm ' + s + 's left' : m + 'm ' + s + 's left');
  }

  /* -------------------------------------------------------------- GOOGLE AUTH */
  var gisPromise = null;
  function loadGis() {
    if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve(true);
    if (gisPromise) return gisPromise;
    gisPromise = new Promise(function (resolve) {
      var settled = false;
      var finish = function (v) { if (!settled) { settled = true; resolve(v); } };
      var s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true; s.defer = true;
      s.onload = function () { finish(!!(window.google && window.google.accounts && window.google.accounts.id)); };
      s.onerror = function () { finish(false); };
      setTimeout(function () { finish(!!(window.google && window.google.accounts && window.google.accounts.id)); }, 9000);
      document.head.appendChild(s);
    });
    return gisPromise;
  }

  function hideGoogle() {
    var w = $('#sd-google-wrap'), d = $('#sd-divider');
    if (w) w.classList.add('sd-hidden');
    if (d) d.classList.add('sd-hidden');
  }

  async function setupGoogle() {
    var host = $('#sd-google');
    if (!host) return;
    try {
      if (!state.authConfig) {
        var res = await api('/auth/config');
        if (state.view !== 'signup') return;
        if (!res || !res.ok || !res.enabled || !res.client_id) { state.authConfig = { enabled: false }; }
        else { state.authConfig = { enabled: true, client_id: res.client_id, nonce: res.nonce }; }
      }
      if (!state.authConfig.enabled) { hideGoogle(); return; }
      var loaded = await loadGis();
      if (state.view !== 'signup') return;
      host = $('#sd-google');
      if (!host) return;
      if (!loaded) { hideGoogle(); return; }

      host.setAttribute('data-use_fedcm_for_button', 'true');
      window.google.accounts.id.initialize({
        client_id: state.authConfig.client_id,
        nonce: state.authConfig.nonce,
        callback: onGoogleCredential,
        auto_select: false,
        cancel_on_tap_outside: true,
        use_fedcm_for_prompt: true,
        itp_support: true
      });
      var w = Math.max(200, Math.min(400, host.clientWidth || rootEl.clientWidth - 44 || 320));
      window.google.accounts.id.renderButton(host, {
        type: 'standard', theme: 'outline', size: 'large',
        text: 'continue_with', shape: 'pill', logo_alignment: 'center', width: w
      });
      maybeOneTap();
    } catch (e) {
      hideGoogle();
    }
  }

  function maybeOneTap() {
    if (!cfg.oneTap || state.session || state.view !== 'signup') return;
    if (Date.now() < num(store.get('sd_ot_until'))) return;
    try {
      window.google.accounts.id.prompt(function (n) {
        try {
          var dismissed = n && typeof n.isDismissedMoment === 'function' && n.isDismissedMoment();
          var skipped = n && typeof n.isSkippedMoment === 'function' && n.isSkippedMoment();
          if (dismissed || skipped) store.set('sd_ot_until', String(Date.now() + 3 * 86400000));
        } catch (e) {}
      });
    } catch (e) {}
  }

  function setGoogleBusy(on) {
    state.googleBusy = !!on;
    var b = $('#sd-google-busy');
    if (b) b.classList.toggle('sd-hidden', !on);
  }

  function onGoogleCredential(response) {
    var credential = response && response.credential;
    if (!credential) return;
    var rules = $('#sd-rules');
    if (rules && !rules.checked) {
      state.pendingCredential = credential;
      showMsg('Almost there — tick the Official Rules box above to finish entering.', 'warn');
      try { rules.focus(); } catch (e) {}
      return;
    }
    submitGoogle(credential);
  }

  async function submitGoogle(credential) {
    if (state.googleBusy) return;
    var rulesEl = $('#sd-rules'), consentEl = $('#sd-consent');
    setGoogleBusy(true);
    var res = await api('/auth/google', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        credential: credential,
        nonce: (state.authConfig && state.authConfig.nonce) || '',
        rules: !!(rulesEl && rulesEl.checked),
        consent: !!(consentEl && consentEl.checked),
        ref: currentRef()
      })
    });
    setGoogleBusy(false);

    if (res && res.ok && res.session) {
      store.set('sd_session', res.session);
      state.session = res.session;
      state.verifyError = null;
      state.pendingCredential = null;
      state.celebrate = true;
      clearMsg();
      await loadDashboard();
      return;
    }
    showMsg((res && res.error) || 'Google sign-in failed. Please use the email option below.', 'err');
    state.pendingCredential = null;
    state.authConfig = null;   // nonce may be consumed — get a fresh one
    setupGoogle();
  }

  /* --------------------------------------------------------------- FORM SUBMIT */
  async function submitEmail() {
    var btn = $('#sd-submit'), emailEl = $('#sd-email');
    var rulesEl = $('#sd-rules'), consentEl = $('#sd-consent');
    if (!btn || !emailEl) return;

    if (!rulesEl || !rulesEl.checked) {
      showMsg('Please accept the Official Rules and Privacy Policy to enter.', 'err');
      try { rulesEl.focus(); } catch (e) {}
      return;
    }
    var email = String(emailEl.value || '').trim();
    if (!email || email.indexOf('@') < 1) {
      showMsg('Please enter a valid email address.', 'err');
      emailEl.focus();
      return;
    }

    var token = '';
    try { token = window.turnstile ? (window.turnstile.getResponse(state.turnstileId) || '') : ''; } catch (e) { token = ''; }

    btn.disabled = true;
    btn.innerHTML = '<span class="sd-spinner sd-spinner-sm sd-spinner-light"></span>';
    clearMsg();

    var res = await api('/signup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email,
        rules: true,
        consent: !!(consentEl && consentEl.checked),
        ref: currentRef(),
        'cf-turnstile-response': token
      })
    });

    if (res && res.ok) {
      state.pending = {
        kind: res.needs_auth ? 'login' : 'verify',
        email: email,
        message: res.message || 'Check your inbox for the link.'
      };
      state.view = 'pending';
      render();
      return;
    }

    showMsg((res && res.error) || 'Signup failed. Please try again.', 'err');
    btn.disabled = false;
    btn.textContent = 'Get My Entries';
    try { if (window.turnstile) window.turnstile.reset(state.turnstileId); } catch (e) {}
  }

  /* -------------------------------------------------------------- DATA LOADERS */
  function applyMe(res) {
    state.me = res.me;
    state.today = res.today || {};
    state.referrals = res.referrals || { total: 0, qualified: 0 };
    state.unread = num(res.unread_notifications);
    state.rates = res.rates || DEFAULT_RATES;
    state.flags = res.flags || { offerwall: true, google_auth: false };
    if (res.campaign) {
      state.campaign = res.campaign;
      if (res.campaign.now) state.clockOffset = num(res.campaign.now) - Math.floor(Date.now() / 1000);
    }
    state.lastFetch = Date.now();
  }

  async function loadDashboard() {
    state.view = 'loading';
    render();
    var res = await api('/me?session=' + encodeURIComponent(state.session));
    if (!res || !res.ok || !res.me) {
      hardSignOut(false);
      return;
    }
    applyMe(res);
    state.view = 'dashboard';
    render();
  }

  async function refresh() {
    if (!state.session || state.view !== 'dashboard' || state.refreshing) return;
    state.refreshing = true;
    var prev = num(state.me && state.me.points);
    var res = await api('/me?session=' + encodeURIComponent(state.session));
    state.refreshing = false;
    if (!res || !res.ok || !res.me) {
      if (res && res._network) return;      // transient — keep the session
      hardSignOut(false);
      return;
    }
    applyMe(res);
    patchDashboard(prev);
    updateCountdown();
  }

  function hardSignOut(notify) {
    store.del('sd_session');
    state.session = null;
    state.me = null; state.today = null; state.notifs = null;
    state.notifsOpen = false; state.unread = 0;
    state.authConfig = null;
    try { if (window.google && window.google.accounts && window.google.accounts.id) window.google.accounts.id.disableAutoSelect(); } catch (e) {}
    state.view = 'signup';
    render();
    loadCampaign();
    if (notify) toast('Signed out.', 'ok');
  }

  async function loadCampaign() {
    var res = await api('/campaign');
    if (res && res.ok && res.campaign) {
      state.campaign = res.campaign;
      if (res.campaign.now) state.clockOffset = num(res.campaign.now) - Math.floor(Date.now() / 1000);
      if (state.view === 'signup') {
        var h = $('h2', rootEl), p = $('.sd-prize', rootEl);
        if (h && res.campaign.title) h.textContent = res.campaign.title;
        if (p && res.campaign.prize) p.textContent = '🏆 ' + res.campaign.prize;
      }
      updateCountdown();
    }
  }

  /* ------------------------------------------------------------------ ACTIONS */
  async function doCheckin(btn) {
    if (!btn) return;
    btn.disabled = true;
    btn.innerHTML = '<span class="sd-spinner sd-spinner-sm sd-spinner-light"></span>';
    var res = await api('/checkin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session: state.session })
    });
    if (res && res.ok) {
      var prev = num(state.me && state.me.points);
      state.me.points = prev + num(res.awarded);
      state.today.checked_in = true;
      var slot = $('#sd-checkin-slot');
      if (slot) { slot.setAttribute('data-state', 'done'); slot.innerHTML = '<span class="sd-badge-done">Claimed ✓</span>'; }
      animateNumber($('#sd-points'), prev, num(state.me.points));
      toast('+' + num(res.awarded) + ' entries — see you tomorrow!', 'ok');
    } else {
      btn.disabled = false;
      btn.textContent = '+' + num(rates().checkin);
      toast((res && res.error) || 'Check-in failed. Please try again.', 'err');
      if (res && res.error === 'Already checked in today.') { state.today.checked_in = true; patchDashboard(num(state.me.points)); }
    }
  }

  async function doOfferwall(btn) {
    if (!btn) return;
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Opening…';
    var res = await api('/offerwall-link?session=' + encodeURIComponent(state.session));
    if (res && res.ok && res.url) {
      var win = window.open(res.url, '_blank', 'noopener');
      state.fastUntil = Date.now() + 180000;
      state.lastFetch = 0;
      toast(win ? 'Complete a task — your entries update here automatically.' : 'Allow pop-ups, then tap Earn entries again.', win ? 'ok' : 'err', 4200);
    } else {
      toast((res && res.error) || 'Could not open the bonus wall. Try again.', 'err');
      if (res && /paused/i.test(String(res.error || ''))) {
        state.flags.offerwall = false;
        patchDashboard(num(state.me && state.me.points));
      }
    }
    var live = $('#sd-offerwall-btn');
    if (live) { live.disabled = false; live.textContent = label; }
  }

  async function doShare() {
    var me = state.me || {};
    var url = cfg.homeUrl + '/?ref=' + encodeURIComponent(me.referral_code || '');
    var R = rates();
    var data = {
      title: 'StackDeals Giveaway',
      text: 'Join me in this free giveaway — we both get +' + num(R.referral_verify) + ' entries when you sign up.',
      url: url
    };
    if (navigator.share) {
      try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    copyText(url, $('#sd-ref-link') ? $('[data-act="copy-ref"]') : null);
  }

  /* -------------------------------------------------------- DELEGATED EVENTS */
  function onClick(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t || !rootEl.contains(t)) return;
    var act = t.getAttribute('data-act');

    if (act === 'copy-ref') { copyText($('#sd-ref-link') ? $('#sd-ref-link').value : '', t); return; }
    if (act === 'share-ref') { doShare(); return; }
    if (act === 'checkin') { doCheckin(t); return; }
    if (act === 'offerwall') { doOfferwall(t); return; }
    if (act === 'bell') { toggleNotifs(); return; }
    if (act === 'signout') { hardSignOut(true); return; }
    if (act === 'refresh-status') {
      t.disabled = true; t.textContent = 'Checking…';
      if (state.session) { loadDashboard(); }
      else { window.location.reload(); }
      return;
    }
    if (act === 'back-signup') {
      state.pending = null; state.view = 'signup'; state.authConfig = null; render(); loadCampaign();
      return;
    }
  }

  function onSubmit(e) {
    if (e.target && e.target.id === 'sd-form') { e.preventDefault(); submitEmail(); }
  }

  function onChange(e) {
    var el = e.target;
    if (!el) return;
    if (el.id === 'sd-rules' && el.checked && state.pendingCredential) {
      var c = state.pendingCredential;
      state.pendingCredential = null;
      clearMsg();
      submitGoogle(c);
    }
  }

  /* -------------------------------------------------------------- LIFECYCLE */
  function startLoops() {
    if (state.clockTimer) clearInterval(state.clockTimer);
    state.clockTimer = setInterval(updateCountdown, 1000);

    if (state.pollTimer) clearInterval(state.pollTimer);
    state.pollTimer = setInterval(function () {
      if (state.view !== 'dashboard') return;
      if (document.visibilityState === 'hidden') return;
      var now = Date.now();
      var fast = now < state.fastUntil;
      var due = fast ? (now - state.lastFetch >= 8000) : (now - state.lastFetch >= cfg.pollMs);
      if (due) refresh();
    }, 4000);

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.view === 'dashboard') refresh();
    });
    window.addEventListener('focus', function () {
      if (state.view === 'dashboard') refresh();
    });
  }

  async function init() {
    rootEl.addEventListener('click', onClick);
    rootEl.addEventListener('submit', onSubmit);
    rootEl.addEventListener('change', onChange);
    startLoops();

    var params = new URLSearchParams(window.location.search);
    var refParam = params.get('ref');
    if (refParam && /^[a-zA-Z0-9_-]{3,20}$/.test(refParam)) store.set('sd_ref', refParam);

    var verifyToken = params.get('verify');
    var loginToken = params.get('login');
    var token = verifyToken || loginToken;

    if (token) {
      state.view = 'loading';
      render();
      var res = await api((verifyToken ? '/verify?token=' : '/login?token=') + encodeURIComponent(token));
      if (res && res.ok && res.session) {
        store.set('sd_session', res.session);
        state.session = res.session;
        state.verifyError = null;
        state.celebrate = !!verifyToken;
      } else {
        state.verifyError = (res && res.error) || 'That link is invalid or has expired.';
        store.del('sd_session');
        state.session = null;
      }
      var keep = params.get('ref');
      try {
        window.history.replaceState({}, document.title, window.location.pathname + (keep ? '?ref=' + encodeURIComponent(keep) : ''));
      } catch (e) {}
    }

    if (state.session) { await loadDashboard(); return; }

    state.view = 'signup';
    render();
    loadCampaign();
  }

  init();
})();
```
