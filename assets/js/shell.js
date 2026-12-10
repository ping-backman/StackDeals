/* ============================================================================
   STACKDEALS · SHARED SHELL  (shell.js)
   ----------------------------------------------------------------------------
   One header, one menu, one notification bell, one session — on every page.

   LOAD ORDER
     <link rel="stylesheet" href="/assets/css/tokens.css">
     <link rel="stylesheet" href="/assets/css/components.css">
     <script src="/assets/js/shell.js" defer></script>

   MOUNT
     <body class="sd" data-surface="deals">
       <div id="sd-shell"></div>
       ...page content...
     </body>

   data-surface: "home" | "deals" | "bonus" | "giveaway" | "legal"
   If #sd-shell is absent the shell renders no header, but window.SD still
   provides session, toast, sheet, notify and badge to the page.

   NO DEPENDENCIES. No CDN. No fonts. Nothing to fail offline.
   ========================================================================== */
(function () {
  'use strict';

  if (window.__sdShellLoaded) return;
  window.__sdShellLoaded = true;

  /* ------------------------------------------------------------------ ROUTES
     Single place to change addresses. When the offerwall folder is renamed,
     change bonus below from '/offerwall/' to '/bonus/' — nothing else.
     ------------------------------------------------------------------------ */
  var ROUTES = {
    home:     '/',
    deals:    '/deals/',
    bonus:    '/offerwall/',
    giveaway: '/giveaway.html',
    rules:    '/contest-rules.html',
    privacy:  '/privacy.html',
    terms:    '/terms.html',
    contact:  '/contact.html'
  };

  var API = '/api';
  var SESSION_KEY = 'sd_session';
  var REF_KEY = 'sd_ref';
  var CAMPAIGN_CACHE_KEY = 'sd_campaigns_cache';
  var CAMPAIGN_CACHE_MS = 5 * 60 * 1000;
  var POLL_MS = 45000;

  var SURFACE_LABEL = {
    home: '', deals: 'Finds', bonus: 'Bonus Tasks', giveaway: 'Giveaway', legal: ''
  };

  /* ------------------------------------------------------------------ UTILS */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function num(n) { var v = Number(n); return isFinite(v) ? v : 0; }
  function fmt(n) { return num(n).toLocaleString(); }
  function ago(ts) {
    var s = Math.max(0, Math.floor(Date.now() / 1000) - num(ts));
    if (s < 60) return 'now';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    if (s < 86400) return Math.floor(s / 3600) + 'h';
    return Math.floor(s / 86400) + 'd';
  }
  function safeUrl(u) {
    var s = String(u == null ? '' : u).trim();
    if (/^https?:\/\//i.test(s)) return s;
    if (/^\/[^/]/.test(s) || s === '/') return s;
    return '';
  }
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var mem = {
    get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  };

  /** Never throws. Always returns an object. */
  async function api(path, opts) {
    var res;
    try {
      res = await fetch(API + path, opts || {});
    } catch (e) {
      return { ok: false, error: 'Cannot reach the server. Check your connection.', _net: true };
    }
    var text = '';
    try { text = await res.text(); } catch (e) {}
    try {
      var d = JSON.parse(text);
      if (d && typeof d === 'object') return d;
      return { ok: false, error: 'Unexpected response (HTTP ' + res.status + ').' };
    } catch (e) {
      return { ok: false, error: 'Server error (HTTP ' + res.status + ').' };
    }
  }

  /* ------------------------------------------------------------------ STATE */
  var S = {
    surface: 'home',
    session: null,
    me: null,
    unread: 0,
    points: 0,
    campaigns: [],
    primary: null,
    notifs: null,
    loadingMe: false,
    loadingNotifs: false,
    lastMe: 0,
    drawerOpen: false,
    sheetOpen: false,
    sheetOnClose: null,
    lastFocus: null,
    baseTitle: document.title,
    pollTimer: null,
    mounted: false,
    offline: false
  };

  var bus = {};
  function on(evt, fn) { (bus[evt] = bus[evt] || []).push(fn); }
  function emit(evt, data) { (bus[evt] || []).forEach(function (f) { try { f(data); } catch (e) {} }); }

  /* --------------------------------------------------- SHELL-ONLY STYLES
     Composite pieces the shell owns (entries pill, inbox rows). Injected once
     so components.css never needs editing as the shell evolves.
     -------------------------------------------------------------------- */
  var SHELL_CSS = [
    '.sd-entries{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:linear-gradient(135deg,#fffbeb,#fef3c7);border:1px solid #fde68a;color:#92400e;font-size:12px;font-weight:800;white-space:nowrap;flex:0 0 auto}',
    '.sd-entries b{font-variant-numeric:tabular-nums;font-size:13.5px;font-weight:900}',
    '.sd-entries.bump{animation:sd-bump .6s ease}',
    '@keyframes sd-bump{0%,100%{transform:none}35%{transform:scale(1.09)}}',
    '.sd-nav-cta{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border-radius:999px;background:linear-gradient(135deg,#d97706,#f59e0b 55%,#fbbf24);color:#3a2500;font-size:12px;font-weight:900;white-space:nowrap;flex:0 0 auto;border:none;cursor:pointer;font-family:inherit}',
    '.sd-nav-cta:hover{filter:brightness(1.07);text-decoration:none;color:#3a2500}',
    '.sd-inbox{display:flex;flex-direction:column;gap:0;border:1px solid var(--sd-line);border-radius:var(--sd-r);overflow:hidden;background:var(--sd-surface-2)}',
    '.sd-inbox-row{display:flex;gap:11px;align-items:flex-start;padding:12px 14px;border-bottom:1px solid #eaeff7;font-size:13px;color:#334155;line-height:1.5}',
    '.sd-inbox-row:last-child{border-bottom:none}',
    '.sd-inbox-row.unread{background:#eff6ff}',
    '.sd-inbox-row .g{flex:1;min-width:0}',
    '.sd-inbox-row time{color:var(--sd-faint);font-size:10.5px;white-space:nowrap;flex:0 0 auto;padding-top:2px}',
    '.sd-inbox-row .cid{display:block;font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--sd-muted);margin-top:3px}',
    '.sd-inbox-empty{padding:26px 18px;text-align:center;color:var(--sd-muted);font-size:13px}',
    '.sd-inbox-empty .big{font-size:30px;display:block;margin-bottom:8px;opacity:.75}',
    '.sd-shell-spacer{height:var(--sd-nav-h)}',
    '.sd-offline{background:#fffbeb;border-bottom:1px solid #fde68a;color:#92400e;font-size:12px;font-weight:700;text-align:center;padding:7px 14px}',
    '@media(max-width:600px){.sd-entries{padding:5px 10px;font-size:11px}.sd-entries b{font-size:12.5px}.sd-nav-cta{padding:6px 11px;font-size:11px}}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('sd-shell-css')) return;
    var el = document.createElement('style');
    el.id = 'sd-shell-css';
    el.textContent = SHELL_CSS;
    document.head.appendChild(el);
  }

  /* ------------------------------------------------------------------ TOAST */
  var toastHost = null;
  function toast(msg, kind, ms) {
    if (!toastHost) {
      toastHost = document.createElement('div');
      toastHost.className = 'sd-toasts';
      toastHost.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastHost);
    }
    var el = document.createElement('div');
    el.className = 'sd-toast' + (kind ? ' ' + kind : '');
    el.textContent = String(msg);
    toastHost.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('in'); });
    setTimeout(function () {
      el.classList.remove('in');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 280);
    }, Math.max(1700, num(ms) || 3300));
    while (toastHost.children.length > 3) toastHost.removeChild(toastHost.firstChild);
  }

  /* ------------------------------------------------------------------ SHEET */
  var sheetEl = null, sheetOverlay = null;

  function buildSheet() {
    if (sheetEl) return;
    sheetOverlay = document.createElement('div');
    sheetOverlay.className = 'sd-sheet-overlay';
    sheetOverlay.addEventListener('click', closeSheet);
    document.body.appendChild(sheetOverlay);

    sheetEl = document.createElement('div');
    sheetEl.className = 'sd-sheet';
    sheetEl.setAttribute('role', 'dialog');
    sheetEl.setAttribute('aria-modal', 'true');
    sheetEl.innerHTML =
      '<div class="sd-sheet-grip"></div>' +
      '<div class="sd-sheet-head"><h3 id="sd-sheet-title">Details</h3>' +
      '<button class="sd-sheet-close" id="sd-sheet-x" aria-label="Close">✕</button></div>' +
      '<div class="sd-sheet-body" id="sd-sheet-body"></div>';
    document.body.appendChild(sheetEl);
    document.getElementById('sd-sheet-x').addEventListener('click', closeSheet);

    sheetEl.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var f = sheetEl.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  function openSheet(opts) {
    buildSheet();
    opts = opts || {};
    S.lastFocus = document.activeElement;
    document.getElementById('sd-sheet-title').textContent = opts.title || 'Details';
    document.getElementById('sd-sheet-body').innerHTML = opts.html || '';
    S.sheetOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;
    sheetOverlay.classList.add('open');
    sheetEl.classList.add('open');
    S.sheetOpen = true;
    document.body.style.overflow = 'hidden';
    if (typeof opts.onMount === 'function') {
      try { opts.onMount(document.getElementById('sd-sheet-body')); } catch (e) {}
    }
    setTimeout(function () {
      var f = sheetEl.querySelector('input,select,textarea,button:not(.sd-sheet-close),a[href]');
      if (f) f.focus(); else document.getElementById('sd-sheet-x').focus();
    }, 60);
  }

  function closeSheet() {
    if (!sheetEl || !S.sheetOpen) return;
    sheetEl.classList.remove('open');
    sheetOverlay.classList.remove('open');
    S.sheetOpen = false;
    if (!S.drawerOpen) document.body.style.overflow = '';
    if (S.lastFocus && S.lastFocus.focus) { try { S.lastFocus.focus(); } catch (e) {} }
    if (S.sheetOnClose) { try { S.sheetOnClose(); } catch (e) {} S.sheetOnClose = null; }
  }

  /* ------------------------------------------------------------------ BADGE */
  function badge(n) {
    var v = Math.max(0, num(n));
    document.title = v > 0 ? '(' + v + ') ' + S.baseTitle : S.baseTitle;
    try {
      if (v > 0 && navigator.setAppBadge) navigator.setAppBadge(v).catch(function () {});
      else if (navigator.clearAppBadge) navigator.clearAppBadge().catch(function () {});
    } catch (e) {}
  }

  /* --------------------------------------------------------------- SESSION */
  function readSessionFromUrl() {
    try {
      var p = new URLSearchParams(location.search);
      var s = p.get('session');
      if (s) {
        store.set(SESSION_KEY, s);
        p.delete('session');
        var q = p.toString();
        history.replaceState({}, document.title, location.pathname + (q ? '?' + q : '') + location.hash);
      }
      var ref = p.get('ref');
      if (ref && /^[a-zA-Z0-9_-]{3,20}$/.test(ref)) store.set(REF_KEY, ref);
    } catch (e) {}
    S.session = store.get(SESSION_KEY) || null;
  }

  async function refreshMe(force) {
    if (!S.session || S.loadingMe) return;
    if (!force && Date.now() - S.lastMe < 4000) return;
    S.loadingMe = true;
    var res = await api('/me?session=' + encodeURIComponent(S.session));
    S.loadingMe = false;
    S.lastMe = Date.now();

    if (res && res._net) { setOffline(true); return; }
    setOffline(false);

    if (!res || !res.ok || !res.me) {
      clearSession();
      return;
    }
    var prevPoints = S.points;
    S.me = res.me;
    S.unread = num(res.unread_notifications);
    S.points = res.campaign_points != null ? num(res.campaign_points) : num(res.me.points);
    badge(S.unread);
    paintIdentity();
    if (prevPoints && S.points > prevPoints) {
      toast('+' + fmt(S.points - prevPoints) + ' entries confirmed 🎉', 'gold');
      var pill = document.getElementById('sd-entries');
      if (pill) { pill.classList.add('bump'); setTimeout(function () { pill.classList.remove('bump'); }, 640); }
    }
    emit('sd:me', { me: S.me, points: S.points, unread: S.unread });
  }

  function clearSession() {
    store.del(SESSION_KEY);
    S.session = null; S.me = null; S.unread = 0; S.points = 0; S.notifs = null;
    badge(0);
    paintIdentity();
    emit('sd:session', { signedIn: false });
  }

  function setSession(token) {
    if (!token) return;
    store.set(SESSION_KEY, token);
    S.session = token;
    S.lastMe = 0;
    refreshMe(true);
    emit('sd:session', { signedIn: true });
  }

  function setOffline(on) {
    if (S.offline === on) return;
    S.offline = on;
    var bar = document.getElementById('sd-offline');
    if (on) {
      if (!bar && S.mounted) {
        bar = document.createElement('div');
        bar.id = 'sd-offline';
        bar.className = 'sd-offline';
        bar.textContent = 'Offline — showing what we last loaded. Reconnect to refresh.';
        var host = document.getElementById('sd-shell');
        if (host) host.appendChild(bar);
      }
    } else if (bar) { bar.remove(); }
  }

  /* -------------------------------------------------------------- CAMPAIGNS */
  async function loadCampaigns() {
    try {
      var raw = mem.get(CAMPAIGN_CACHE_KEY);
      if (raw) {
        var c = JSON.parse(raw);
        if (c && c.t && Date.now() - c.t < CAMPAIGN_CACHE_MS && Array.isArray(c.list)) {
          S.campaigns = c.list;
          S.primary = c.list[0] || null;
          paintBeacon();
          return S.campaigns;
        }
      }
    } catch (e) {}
    var res = await api('/campaigns');
    if (res && res.ok && Array.isArray(res.campaigns)) {
      S.campaigns = res.campaigns;
      S.primary = res.campaigns[0] || null;
      mem.set(CAMPAIGN_CACHE_KEY, JSON.stringify({ t: Date.now(), list: S.campaigns }));
      paintBeacon();
      emit('sd:campaigns', S.campaigns);
    }
    return S.campaigns;
  }

  /* ------------------------------------------------------------ NOTIFICATIONS */
  async function openInbox() {
    if (!S.session) {
      openSheet({
        title: 'Stay in the loop',
        html:
          '<p style="font-size:13.5px;color:var(--sd-body);margin-bottom:14px">' +
          'Enter a giveaway to get your entry balance, updates and winner alerts in one place.</p>' +
          '<a class="sd-btn warm full" href="' + esc(ROUTES.giveaway) + '">Enter free →</a>' +
          '<p style="font-size:11.5px;color:var(--sd-muted);text-align:center;margin-top:12px">' +
          'No purchase necessary. 18+, US / UK / CA.</p>'
      });
      return;
    }
    openSheet({
      title: 'Your updates',
      html: '<div class="sd-inbox"><div class="sd-inbox-empty">Loading…</div></div>'
    });
    if (S.loadingNotifs) return;
    S.loadingNotifs = true;
    var res = await api('/notifications?session=' + encodeURIComponent(S.session));
    S.loadingNotifs = false;
    var body = document.getElementById('sd-sheet-body');
    if (!body) return;

    if (!res || !res.ok) {
      body.innerHTML = '<div class="sd-inbox"><div class="sd-inbox-empty">' +
        esc((res && res.error) || 'Could not load updates.') + '</div></div>';
      return;
    }
    var list = res.notifications || [];
    S.notifs = list;

    if (!list.length) {
      body.innerHTML =
        '<div class="sd-inbox"><div class="sd-inbox-empty"><span class="big">🔔</span>' +
        'No updates yet. Complete a bonus task or check in daily to get your first one.</div></div>' +
        '<a class="sd-btn ghost full" style="margin-top:14px" href="' + esc(ROUTES.giveaway) + '">Go to my entries</a>';
    } else {
      body.innerHTML =
        '<div class="sd-inbox">' + list.map(function (n) {
          var cname = '';
          if (n.campaign_id) {
            var hit = S.campaigns.filter(function (c) { return c.id === n.campaign_id; })[0];
            cname = '<span class="cid">' + esc(hit ? hit.title : n.campaign_id) + '</span>';
          }
          return '<div class="sd-inbox-row' + (num(n.read) === 0 ? ' unread' : '') + '">' +
            '<div class="g">' + esc(n.message) + cname + '</div>' +
            '<time>' + ago(n.created_at) + '</time></div>';
        }).join('') + '</div>' +
        '<a class="sd-btn ghost full" style="margin-top:14px" href="' + esc(ROUTES.giveaway) + '">Go to my entries</a>';
    }

    if (S.unread > 0) {
      await api('/notifications/read', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session: S.session })
      });
      S.unread = 0;
      badge(0);
      paintIdentity();
      emit('sd:notify', { unread: 0 });
    }
  }

  /* ------------------------------------------------------------------ RENDER */
  function detectSurface() {
    var explicit = document.body.getAttribute('data-surface');
    if (explicit && SURFACE_LABEL.hasOwnProperty(explicit)) return explicit;
    var p = location.pathname.toLowerCase();
    if (/^\/deals(\/|$)/.test(p)) return 'deals';
    if (/^\/(bonus|offerwall)(\/|$)/.test(p)) return 'bonus';
    if (/giveaway/.test(p)) return 'giveaway';
    if (/(privacy|terms|contest-rules|contact)/.test(p)) return 'legal';
    return 'home';
  }

  function navLinks() {
    var out = [];
    if (S.surface !== 'deals') out.push({ href: ROUTES.deals, label: 'Deals' });
    if (S.surface !== 'giveaway' && S.surface !== 'home') out.push({ href: ROUTES.giveaway, label: 'Giveaways' });
    if (S.surface === 'home' || S.surface === 'legal') out.push({ href: ROUTES.giveaway, label: 'Giveaways' });
    if (S.surface !== 'bonus') out.push({ href: ROUTES.bonus, label: 'Bonus Tasks' });
    out.push({ href: ROUTES.rules, label: 'Rules' });
    var seen = {}, uniq = [];
    out.forEach(function (l) { if (!seen[l.href + l.label]) { seen[l.href + l.label] = 1; uniq.push(l); } });
    return uniq.slice(0, 4);
  }

  function renderShell() {
    var host = document.getElementById('sd-shell');
    if (!host) return;
    S.mounted = true;

    var links = navLinks().map(function (l) {
      return '<a href="' + esc(l.href) + '">' + esc(l.label) + '</a>';
    }).join('');

    var suffix = SURFACE_LABEL[S.surface] || '';

    host.innerHTML =
      '<nav class="sd-nav"><div class="sd-nav-in">' +
        '<a href="' + esc(ROUTES.home) + '" class="sd-logo">' +
          '<span class="sd-mark">S</span>' +
          '<span class="sd-word">Stack<b>Deals</b></span>' +
          (suffix ? '<span class="sd-surface">' + esc(suffix) + '</span>' : '') +
        '</a>' +
        '<div class="sd-nav-links">' + links + '</div>' +
        '<div class="sd-nav-right">' +
          '<span class="sd-beacon" id="sd-beacon" title="Loading"><i></i><span id="sd-beacon-text">…</span></span>' +
          '<span id="sd-identity"></span>' +
          '<button class="sd-burger" id="sd-burger" aria-label="Menu" aria-expanded="false"><b></b></button>' +
        '</div>' +
      '</div></nav>' +
      '<div class="sd-scrim" id="sd-scrim"></div>' +
      '<div class="sd-drawer" id="sd-drawer"><div class="sd-drawer-in" id="sd-drawer-in"></div></div>' +
      '<div class="sd-shell-spacer"></div>';

    document.getElementById('sd-burger').addEventListener('click', function () { setDrawer(!S.drawerOpen); });
    document.getElementById('sd-scrim').addEventListener('click', function () { setDrawer(false); });

    paintIdentity();
    paintDrawer();
    paintBeacon();
  }

  function paintIdentity() {
    var slot = document.getElementById('sd-identity');
    if (!slot) return;
    if (S.session && S.me) {
      slot.innerHTML =
        '<span class="sd-entries" id="sd-entries" title="Your entries in the current giveaway">🎟️ <b>' + fmt(S.points) + '</b></span>' +
        '<button class="sd-bell" id="sd-bell" aria-label="Updates">🔔' +
        (S.unread > 0 ? '<b>' + num(S.unread) + '</b>' : '') + '</button>';
      var b = document.getElementById('sd-bell');
      if (b) b.addEventListener('click', openInbox);
    } else if (S.session) {
      slot.innerHTML = '<button class="sd-bell" id="sd-bell" aria-label="Updates">🔔</button>';
      var b2 = document.getElementById('sd-bell');
      if (b2) b2.addEventListener('click', openInbox);
    } else {
      slot.innerHTML = '<a class="sd-nav-cta" href="' + esc(ROUTES.giveaway) + '">🎁 Enter free</a>';
    }
  }

  function paintBeacon() {
    var el = document.getElementById('sd-beacon');
    var txt = document.getElementById('sd-beacon-text');
    if (!el || !txt) return;
    if (!S.campaigns.length) { el.className = 'sd-beacon off'; txt.textContent = '—'; el.title = 'No live giveaway'; return; }
    el.className = 'sd-beacon';
    txt.textContent = S.campaigns.length > 1 ? S.campaigns.length + ' live' : 'Live';
    el.title = S.campaigns.length + ' giveaway' + (S.campaigns.length === 1 ? '' : 's') + ' accepting entries';
  }

  function paintDrawer() {
    var box = document.getElementById('sd-drawer-in');
    if (!box) return;
    var rows = [];
    rows.push('<a class="sd-dl" href="' + esc(ROUTES.deals) + '"><span class="sd-dl-g">🔥 Hot Deals<small>Verified Amazon finds</small></span></a>');
    rows.push('<a class="sd-dl" href="' + esc(ROUTES.giveaway) + '"><span class="sd-dl-g">🎁 Giveaways<small>Free to enter</small></span></a>');
    rows.push('<a class="sd-dl" href="' + esc(ROUTES.bonus) + '"><span class="sd-dl-g">⚡ Bonus Tasks<small>Stack more entries</small></span></a>');
    if (S.session) {
      rows.push('<button class="sd-dl" id="sd-drawer-inbox" style="width:100%;text-align:left;font-family:inherit;cursor:pointer">' +
        '<span class="sd-dl-g">🔔 Your updates<small>' + (S.unread > 0 ? S.unread + ' unread' : 'All caught up') + '</small></span></button>');
    }
    var html = rows.join('');

    if (S.campaigns.length) {
      html += '<div class="sd-dhead">Running now · separate balances</div>' +
        S.campaigns.map(function (c) {
          var left = num(c.ends_at) - Math.floor(Date.now() / 1000);
          var d = Math.floor(left / 86400);
          var when = left <= 0 ? 'closed' : d >= 1 ? d + 'd left' : Math.max(1, Math.floor(left / 3600)) + 'h left';
          var thumb = safeUrl(c.image_url);
          return '<a class="sd-dl" href="' + esc(ROUTES.giveaway + '?id=' + encodeURIComponent(c.id)) + '">' +
            '<span class="sd-thumb"' + (thumb ? ' style="background-image:url(\'' + thumb.replace(/'/g, '%27') + '\')"' : '') + '></span>' +
            '<span class="sd-dl-g">' + esc(c.title) + '<small>' + esc(when) + '</small></span></a>';
        }).join('');
    }

    html += '<div class="sd-dhead">Help &amp; legal</div>' +
      '<a class="sd-dl" href="' + esc(ROUTES.rules) + '"><span class="sd-dl-g">Official Rules<small>Terms of entry</small></span></a>' +
      '<a class="sd-dl" href="' + esc(ROUTES.privacy) + '"><span class="sd-dl-g">Privacy<small>Your data</small></span></a>' +
      '<a class="sd-dl" href="' + esc(ROUTES.contact) + '"><span class="sd-dl-g">Contact support<small>We reply in 24–48h</small></span></a>';

    if (S.session) {
      html += '<button class="sd-link-btn" id="sd-drawer-out" style="margin-top:12px">Sign out</button>';
    }

    box.innerHTML = html;

    var ib = document.getElementById('sd-drawer-inbox');
    if (ib) ib.addEventListener('click', function () { setDrawer(false); setTimeout(openInbox, 180); });
    var ob = document.getElementById('sd-drawer-out');
    if (ob) ob.addEventListener('click', function () { setDrawer(false); clearSession(); toast('Signed out.', 'ok'); });

    box.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setDrawer(false); });
    });
  }

  function setDrawer(open) {
    var d = document.getElementById('sd-drawer');
    var s = document.getElementById('sd-scrim');
    var b = document.getElementById('sd-burger');
    if (!d) return;
    S.drawerOpen = !!open;
    d.classList.toggle('open', S.drawerOpen);
    if (s) s.classList.toggle('open', S.drawerOpen);
    if (b) { b.classList.toggle('open', S.drawerOpen); b.setAttribute('aria-expanded', String(S.drawerOpen)); }
    document.body.style.overflow = (S.drawerOpen || S.sheetOpen) ? 'hidden' : '';
    if (S.drawerOpen) paintDrawer();
  }

  /* ------------------------------------------------------------- MOBILE BAR */
  var barEl = null;
  function setBar(opts) {
    opts = opts || {};
    if (!barEl) {
      barEl = document.createElement('div');
      barEl.className = 'sd-bar away';
      barEl.innerHTML = '<div class="sd-bar-info"><b id="sd-bar-title"></b><small id="sd-bar-sub"></small></div>' +
        '<button class="sd-btn warm" id="sd-bar-btn"></button>';
      document.body.appendChild(barEl);
    }
    document.getElementById('sd-bar-title').textContent = opts.title || '';
    document.getElementById('sd-bar-sub').textContent = opts.sub || '';
    var btn = document.getElementById('sd-bar-btn');
    btn.textContent = opts.label || 'Open';
    btn.disabled = !!opts.disabled;
    btn.onclick = function () { if (typeof opts.onClick === 'function') opts.onClick(); };
    barEl.classList.remove('away');
  }
  function hideBar() { if (barEl) barEl.classList.add('away'); }

  /* ------------------------------------------------------------------ LOOPS */
  function startLoops() {
    if (S.pollTimer) clearInterval(S.pollTimer);
    S.pollTimer = setInterval(function () {
      if (document.visibilityState === 'hidden') return;
      if (!S.session) return;
      refreshMe(false);
    }, POLL_MS);

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && S.session) refreshMe(true);
    });
    window.addEventListener('focus', function () { if (S.session) refreshMe(false); });
    window.addEventListener('online', function () { setOffline(false); if (S.session) refreshMe(true); });
    window.addEventListener('offline', function () { setOffline(true); });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (S.sheetOpen) { closeSheet(); return; }
      if (S.drawerOpen) setDrawer(false);
    });
  }

  /* ------------------------------------------------------------------- BOOT */
  function boot() {
    document.body.classList.add('sd');
    S.surface = detectSurface();
    injectCss();
    readSessionFromUrl();
    renderShell();
    startLoops();
    badge(0);

    if (S.session) refreshMe(true);

    setTimeout(function () {
      loadCampaigns().then(function () { paintDrawer(); });
    }, 350);

    emit('sd:ready', { surface: S.surface, signedIn: !!S.session });
  }

  /* ------------------------------------------------------------- PUBLIC API */
  window.SD = {
    routes: ROUTES,
    surface: function () { return S.surface; },
    esc: esc, num: num, fmt: fmt, ago: ago, safeUrl: safeUrl, api: api,
    toast: toast,
    sheet: { open: openSheet, close: closeSheet },
    badge: badge,
    bar: { set: setBar, hide: hideBar },
    beacon: function (live, text) {
      var el = document.getElementById('sd-beacon');
      var t = document.getElementById('sd-beacon-text');
      if (el) el.className = 'sd-beacon' + (live ? '' : ' off');
      if (t && text) t.textContent = text;
    },
    session: {
      get: function () { return S.session; },
      set: setSession,
      clear: clearSession,
      me: function () { return S.me; },
      points: function () { return S.points; },
      unread: function () { return S.unread; },
      refresh: function () { return refreshMe(true); }
    },
    campaigns: function () { return S.campaigns; },
    loadCampaigns: loadCampaigns,
    inbox: openInbox,
    on: on,
    store: store
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
