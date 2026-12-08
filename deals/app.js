const WORKER_URL = "https://api2.getstackdeals.xyz"; // NO trailing slash
const $ = (id) => document.getElementById(id);

const ICONS = {
  thumb: `<svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor"><path d="M2 10.5a1.5 1.5 0 113 0v6a1.5 1.5 0 01-3 0v-6zM6 10.333v5.43a2 2 0 001.106 1.79l.05.025A4 4 0 008.943 18h5.416a2 2 0 001.962-1.608l1.2-6A2 2 0 0015.56 8H12V4a2 2 0 00-2-2 1 1 0 00-1 1v.667a4 4 0 01-.8 2.4L6.8 7.933a4 4 0 00-.8 2.4z" /></svg>`,
  flag: `<svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>`,
  clock: `<svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>`,
  note: `<svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>`,
  share: `<svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>`,
  bars: `<svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="1" y="9" width="3" height="6" rx="1"/><rect x="6" y="6" width="3" height="9" rx="1"/><rect x="11" y="2" width="3" height="13" rx="1"/></svg>`,
  star: `<svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 1.6l2.47 5.01 5.53.8-4 3.9.94 5.5L10 14.2l-4.94 2.6.94-5.5-4-3.9 5.53-.8z"/></svg>`,
  flame: `<svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 1.5c3.1 3.6 4.7 6.3 4.7 8.8A4.7 4.7 0 0110 18.5a4.7 4.7 0 01-4.7-8.2c0-2.5 1.6-5.2 4.7-8.8z"/></svg>`,
  trend: `<svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6l5.5 5.5L12 8l5 5"/><path d="M17 9.5V13h-3.5"/></svg>`,
  noImage: `<svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>`
};

const TYPE_CHIP = { code: "Code", coupon: "Coupon", sns: "S&S", drop: "Price drop" };
const TYPE_LABEL = { code: "Promo code", coupon: "Coupon", sns: "Subscribe & Save", drop: "Price drop" };
const BADGES = [
  { key: "choice", label: "Amazon's Choice", cls: "b-choice", icon: () => ICONS.star },
  { key: "hot", label: "Hot", cls: "b-hot", icon: () => ICONS.flame },
  { key: "low3m", label: "3-Month Low", cls: "b-low3m", icon: () => ICONS.trend }
];

let allDeals = [];
const dealsById = new Map();
let activeCategory = "All";
let activeType = "all";
let activeBadge = "";
let searchQuery = "";
let sortBy = "featured";
let updatedAtText = "";
let impressionObserver = null;
const seenImpressions = new Set();
const votedDeals = new Set(JSON.parse(localStorage.getItem("votedDeals") || "[]"));
const sdSession = (() => {
  const p = new URLSearchParams(location.search);
  if (p.get("session")) localStorage.setItem("sd_session", p.get("session"));
  return localStorage.getItem("sd_session") || "";
})();

/* ---------- helpers ---------- */
function fmtBought(n) {
  n = +n || 0;
  if (n >= 1000) { const k = n / 1000; return (Number.isInteger(k) ? k : Math.round(k)) + "k+"; }
  return n + "+";
}
function shortTitle(t) { return String(t || "").split("|")[0].trim() || String(t || ""); }
function dealTypeKey(d) {
  if (d.promo_code) return "code";
  const c = String(d.clip_coupon_text || "");
  if (/^clip/i.test(c)) return "coupon";
  if (/^subscribe/i.test(c)) return "sns";
  return "drop";
}
function dealTypeLabel(d) { return TYPE_LABEL[dealTypeKey(d)]; }
function cleanBlurb(b) { return String(b || "").replace(/\s*•\s*[\d.,]+k?\+\s*bought last month/gi, "").replace(/\s*•\s*$/, "").trim(); }
function parseBadges(b) { try { const v = JSON.parse(b || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
function badgeSet(d) {
  const out = new Set();
  const push = (raw) => {
    const s = String(raw || "").toLowerCase();
    if (!s) return;
    if (/choice/.test(s)) out.add("choice");
    if (/\bhot\b/.test(s)) out.add("hot");
    if (/3[\s-]?month\s*low|low3m|3-month low/.test(s)) out.add("low3m");
  };
  parseBadges(d.badges).forEach(push);
  push(d.badge);
  if (+d.bought >= 10000) out.add("hot");
  return out;
}
function savedOf(d) {
  let s = d.saved_amount;
  if (s == null && Number.isFinite(+d.regular_price) && Number.isFinite(+d.sale_price)) s = +d.regular_price - +d.sale_price;
  return Number.isFinite(+s) ? +s : 0;
}
function expiryTs(d) {
  if (!d.expiry_date) return Infinity;
  const t = new Date(d.expiry_date).getTime();
  return isNaN(t) ? Infinity : t;
}
function filtersActive() {
  return activeCategory !== "All" || activeType !== "all" || !!activeBadge || !!searchQuery || sortBy !== "featured";
}

/* ---------- boot ---------- */
document.addEventListener("DOMContentLoaded", () => {
  const menuBtn = $("menu-btn"), mobileMenu = $("mobile-menu");
  if (menuBtn && mobileMenu) {
    menuBtn.addEventListener("click", () => { const open = mobileMenu.classList.toggle("hidden") === false; menuBtn.setAttribute("aria-expanded", String(open)); });
    mobileMenu.addEventListener("click", (e) => { if (e.target.closest("a")) mobileMenu.classList.add("hidden"); });
  }

  renderBadgeChips();

  $("search-input").addEventListener("input", (e) => { searchQuery = e.target.value.toLowerCase().trim(); renderDeals(); });
  $("sort-select").addEventListener("change", (e) => { sortBy = e.target.value; renderDeals(); });
  $("type-select").addEventListener("change", (e) => { activeType = e.target.value; renderDeals(); });
  $("clear-filters").addEventListener("click", () => clearFilters(true));

  $("deals-grid").addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;
    if (action === "clear-filters") { clearFilters(true); return; }
    const card = e.target.closest("article[data-id]");
    const id = card ? card.dataset.id : "";
    if (!id) return;
    if (action === "cta") { trackClick(id); return; }
    if (action === "copy") { e.preventDefault(); copyCode(el); return; }
    if (action === "like") { handleUpvote(id, el); return; }
    if (action === "share") { openShareModal(id); return; }
    if (action === "details") { openDetails(id); return; }
    if (action === "filter-type") { e.preventDefault(); setType(el.dataset.type); return; }
    if (action === "report") { openReportPage(id, el.dataset.asin || ""); }
  });

  $("share-close").addEventListener("click", closeShareModal);
  $("share-overlay").addEventListener("click", closeShareModal);
  $("details-close").addEventListener("click", closeDetails);
  $("details-overlay").addEventListener("click", closeDetails);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeShareModal(); closeDetails(); } });
  $("share-copy").addEventListener("click", async () => { const ok = await copyText($("share-url").value); setShareCopyState(ok); if (ok) showToast("Share link copied!"); });
  $("share-copy-anchor").addEventListener("click", async () => {
    const id = $("share-modal").dataset.dealId || "";
    const url = `${location.origin}${location.pathname}#deal-${id}`;
    const ok = await copyText(url);
    showToast(ok ? "In-page link copied!" : "Failed to copy link.", !ok);
    closeShareModal();
  });
  window.addEventListener("hashchange", highlightDeal);
  fetchDeals();
});

function renderBadgeChips() {
  const wrap = $("badge-chips");
  wrap.innerHTML = BADGES.map(b => `<button class="badge-chip ${b.cls} shrink-0" data-badge="${b.key}">${b.icon()}<span>${b.label}</span></button>`).join("");
  wrap.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-badge]");
    if (!btn) return;
    activeBadge = activeBadge === btn.dataset.badge ? "" : btn.dataset.badge;
    renderDeals();
  });
}

function setType(t) {
  activeType = activeType === t ? "all" : t;
  renderDeals();
  showToast(activeType === "all" ? "Type filter cleared" : `Showing ${TYPE_LABEL[activeType]} deals`);
}

function clearFilters(announce) {
  activeCategory = "All"; activeType = "all"; activeBadge = ""; searchQuery = ""; sortBy = "featured";
  $("search-input").value = "";
  renderDeals();
  if (announce) showToast("Filters cleared");
}

/* ---------- data ---------- */
async function fetchDeals() {
  try {
    const res = await fetch(`${WORKER_URL}/api/deals/public`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    allDeals = data.deals || [];
    dealsById.clear();
    allDeals.forEach(d => dealsById.set(String(d.id), d));
    const t = new Date(data.updated_at);
    updatedAtText = isNaN(t) ? "just now" : t.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    renderCategoryPills();
    renderDeals();
    highlightDeal();
  } catch (err) {
    console.error("Error fetching deals:", err);
    $("deals-grid").innerHTML = `<div class="col-span-full text-center py-20 text-red-600"><p class="font-semibold">Failed to load deals.</p><p class="text-sm text-slate-500">Please refresh and try again.</p></div>`;
    $("last-updated").textContent = "Connection error";
  }
}

function renderCategoryPills() {
  const container = $("category-pills");
  container.innerHTML = `<button class="category-btn active shrink-0" data-cat="All">All Deals</button>`;
  const categories = [...new Set(allDeals.map(d => d.category).filter(Boolean))].sort();
  categories.forEach(cat => {
    const btn = document.createElement("button");
    btn.className = "category-btn shrink-0"; btn.dataset.cat = cat; btn.textContent = cat;
    container.appendChild(btn);
  });
  container.addEventListener("click", (e) => {
    const btn = e.target.closest(".category-btn"); if (!btn) return;
    activeCategory = btn.dataset.cat;
    renderDeals();
  });
}

function formatExpiry(expiryDateStr, expiryHint) {
  if (!expiryDateStr && !expiryHint) return "";
  if (expiryDateStr) {
    const expiry = new Date(expiryDateStr); const now = new Date();
    const diffDays = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return "Expired";
    if (diffDays === 0) return "Ends today";
    if (diffDays === 1) return "Ends tomorrow";
    if (diffDays <= 7) return `Ends in ${diffDays} days`;
    return `Expires ${expiry.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }
  return expiryHint;
}

function syncControls() {
  $("category-pills").querySelectorAll(".category-btn").forEach(b => b.classList.toggle("active", b.dataset.cat === activeCategory));
  $("badge-chips").querySelectorAll("[data-badge]").forEach(b => b.classList.toggle("on", b.dataset.badge === activeBadge));
  $("type-select").value = activeType;
  $("sort-select").value = sortBy;
  $("clear-filters").classList.toggle("hidden", !filtersActive());
}

function renderDeals() {
  let filtered = activeCategory === "All" ? [...allDeals] : allDeals.filter(d => d.category === activeCategory);
  if (activeType !== "all") filtered = filtered.filter(d => dealTypeKey(d) === activeType);
  if (activeBadge) filtered = filtered.filter(d => badgeSet(d).has(activeBadge));
  if (searchQuery) {
    filtered = filtered.filter(d =>
      (d.title || "").toLowerCase().includes(searchQuery) ||
      (d.promo_code || "").toLowerCase().includes(searchQuery) ||
      (d.category || "").toLowerCase().includes(searchQuery) ||
      (d.merchant || "").toLowerCase().includes(searchQuery)
    );
  }

  const cmp = {
    featured: () => 0,
    popular: (a, b) => (+b.bought || 0) - (+a.bought || 0),
    saved: (a, b) => savedOf(b) - savedOf(a),
    discount: (a, b) => (+b.discount_pct || 0) - (+a.discount_pct || 0),
    price_asc: (a, b) => (a.sale_price ?? 99999) - (b.sale_price ?? 99999),
    ending: (a, b) => expiryTs(a) - expiryTs(b),
    newest: (a, b) => String(b.verified_at || "").localeCompare(String(a.verified_at || ""))
  }[sortBy] || (() => 0);
  const deadRank = (d) => Number(d.is_dead) === 1 ? 1 : 0;
  filtered.sort((a, b) => deadRank(a) - deadRank(b) || cmp(a, b));

  $("last-updated").textContent = `${filtered.length} of ${allDeals.length} deals · Updated ${updatedAtText}`;
  syncControls();

  const grid = $("deals-grid");
  if (!filtered.length) {
    grid.innerHTML = `<div class="col-span-full text-center py-20 text-slate-500">
      <p class="font-semibold mb-1">No deals match your filters right now.</p>
      <p class="text-sm mb-4">Try a different type, badge or category.</p>
      <button data-action="clear-filters" class="filter-clear mx-auto">✕ Clear filters</button>
    </div>`;
    if (impressionObserver) impressionObserver.disconnect();
    return;
  }

  grid.innerHTML = filtered.map(cardHTML).join("");
  if (impressionObserver) impressionObserver.disconnect();
  impressionObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const id = entry.target.dataset.id;
      if (!seenImpressions.has(id)) { seenImpressions.add(id); beacon({ deal_id: id, type: "impression" }); }
      impressionObserver.unobserve(entry.target);
    });
  }, { threshold: 0.5 });
  grid.querySelectorAll("article[data-id]").forEach(el => { if (!seenImpressions.has(el.dataset.id)) impressionObserver.observe(el); });
}

/* ---------- card ---------- */
function cardHTML(deal) {
  const id = String(deal.id);
  const eid = escapeHtml(id);
  const url = escapeHtml(deal.clean_amazon_url || deal.source_url || "#");
  const dead = Number(deal.is_dead) === 1;
  const reports = Number(deal.dead_reports) || 0;
  const sale = fmtMoney(deal.sale_price);
  const reg = fmtMoney(deal.regular_price);
  const saved = fmtMoney(savedOf(deal)) && savedOf(deal) > 0 ? fmtMoney(savedOf(deal)) : "";
  const pct = Number(deal.discount_pct) > 0 ? `${Math.round(deal.discount_pct)}% OFF` : "";
  const bset = badgeSet(deal);

  let rightBadge = "";
  if (dead) rightBadge = `<span class="absolute top-2 right-2 bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded uppercase z-10 shadow-sm">Expired</span>`;
  else if (reports > 0) rightBadge = `<span class="absolute top-2 right-2 bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded z-10 shadow-sm" title="${reports} community report(s)">⚠ ${reports}</span>`;
  else if (deal.badge) rightBadge = `<span class="absolute top-2 right-2 bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 rounded uppercase z-10 shadow-sm">${escapeHtml(deal.badge)}</span>`;

  const backup = escapeHtml(deal.image_backup || "");
  const imageInner = deal.image_url
    ? `<img src="${escapeHtml(deal.image_url)}" data-backup="${backup}" alt="${escapeHtml(deal.title)}" class="max-h-full max-w-full object-contain ${dead ? "opacity-60" : ""}" loading="lazy" decoding="async" onerror="imgFallback(this)" />
<div class="hidden absolute inset-0 items-center justify-center text-slate-400 text-xs flex-col gap-1">${ICONS.noImage}<span>No Image</span></div>`
    : `<div class="flex flex-col items-center justify-center text-slate-400 text-xs gap-1">${ICONS.noImage}<span>No Image Available</span></div>`;

  const smartExpiry = formatExpiry(deal.expiry_date, deal.expiry_hint);
  const noteInBox = !deal.promo_code && !!deal.clip_coupon_text;
  const metaBits = [];
  if (smartExpiry) metaBits.push(`<span class="flex items-center gap-1 min-w-0 ${smartExpiry === 'Expired' || smartExpiry === 'Ends today' ? 'text-red-600 font-semibold' : ''}">${ICONS.clock}<span class="truncate">${escapeHtml(smartExpiry)}</span></span>`);
  const metaHtml = metaBits.length ? `<div class="px-3 mt-1 flex items-center gap-3 text-[11px] text-slate-500 overflow-hidden">${metaBits.join("")}</div>` : "";

  // Type chip + demand chip share one line.
  const tkey = dealTypeKey(deal);
  const typeChip = `<button data-action="filter-type" data-type="${tkey}" class="sd-type t-${tkey}" title="Show only ${escapeHtml(TYPE_LABEL[tkey])} deals">${escapeHtml(TYPE_CHIP[tkey])}</button>`;
  const demandChip = (+deal.bought > 0)
    ? `<span class="sd-demand">${ICONS.bars}<span>${fmtBought(deal.bought)} bought</span><span class="sd-demand-sub">in 30 days</span></span>`
    : "";
  const chipRow = `<div class="px-3 mt-2 flex items-center gap-2 flex-wrap">${typeChip}${demandChip}</div>`;

  let codeHtml = "";
  if (deal.promo_code) {
    codeHtml = `<div class="mx-3 mt-2 bg-slate-50 border border-dashed border-slate-300 rounded-md p-1.5 flex justify-between items-center gap-2">
<span class="font-mono text-xs font-bold text-slate-700 truncate pl-1">${escapeHtml(deal.promo_code)}</span>
<button data-action="copy" data-code="${escapeHtml(deal.promo_code)}" class="bg-slate-800 text-white text-[10px] font-bold px-2.5 py-1 rounded hover:bg-slate-700 transition-colors shrink-0">Copy</button></div>`;
  } else if (noteInBox) {
    codeHtml = `<div class="mx-3 mt-2 bg-green-50 border border-green-200 rounded-md p-1.5 text-center"><span class="text-[11px] font-bold text-green-800">🎟️ ${escapeHtml(deal.clip_coupon_text)}</span></div>`;
  }

  const ctaHtml = dead
    ? `<div class="w-full bg-slate-200 text-slate-500 text-sm font-bold py-2.5 text-center mt-3 cursor-not-allowed select-none">Deal Expired</div>`
    : `<a href="${url}" target="_blank" rel="nofollow sponsored noopener noreferrer" data-action="cta" class="block w-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold py-2.5 text-center mt-3 transition-colors">Get Deal on Amazon</a>`;

  const hasVoted = votedDeals.has(id);
  const likeClass = hasVoted ? "text-blue-600 bg-blue-50" : "text-slate-500 hover:text-blue-600 hover:bg-slate-100";

  return `
<article data-id="${eid}" id="deal-${eid}" class="deal-card bg-white rounded-xl overflow-hidden flex flex-col h-full">
<div class="relative bg-white h-40 flex items-center justify-center p-3 border-b border-slate-100">
<span class="absolute top-2 left-2 bg-slate-800 text-white text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wide z-10 shadow-sm">${escapeHtml(deal.category || "Deal")}</span>
${rightBadge}
${imageInner}
</div>
<div class="flex-grow flex flex-col">
<a href="${url}" target="_blank" rel="nofollow sponsored noopener noreferrer" data-action="cta" class="block px-3 pt-3 group">
<h3 class="text-sm font-semibold text-slate-900 leading-tight line-clamp-2 group-hover:text-blue-600 transition-colors">${escapeHtml(shortTitle(deal.title))}</h3>
</a>
${metaHtml}
<div class="px-3 mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
<span class="text-xl font-extrabold text-slate-900">${sale || "See price"}</span>
${reg ? `<span class="text-xs text-slate-400 line-through">${reg}</span>` : ""}
${saved ? `<span class="text-xs font-bold text-emerald-600">Save ${saved}</span>` : ""}
${pct ? `<span class="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">${pct}</span>` : ""}
</div>
${chipRow}
${codeHtml}
</div>
${ctaHtml}
<div class="bg-slate-50 border-t border-slate-100 px-3 py-2 flex items-center justify-between text-xs">
<button data-action="like" aria-label="Like deal" class="flex items-center gap-1 font-semibold px-2 py-1 rounded transition-colors ${likeClass}">${ICONS.thumb}<span class="vote-count">${Number(deal.upvotes) || 0}</span></button>
<button data-action="share" aria-label="Share deal" class="sd-share">${ICONS.share}<span>Share</span></button>
<button data-action="details" aria-label="Deal details" class="sd-neutral">Details</button>
<button data-action="report" data-asin="${escapeHtml(deal.asin || "")}" aria-label="Report dead deal" title="Report expired code or price jump" class="flex items-center font-semibold text-slate-500 hover:text-red-600 transition-colors px-2 py-1 rounded hover:bg-slate-100">${ICONS.flag}</button>
</div>
</article>`;
}

function imgFallback(img) {
  const backup = img.dataset.backup;
  if (backup && img.src !== backup) { img.dataset.backup = ""; img.src = backup; return; }
  img.style.display = "none";
  if (img.nextElementSibling) img.nextElementSibling.style.display = "flex";
}

/* ---------- details ---------- */
function openDetails(id) {
  const d = dealsById.get(id); if (!d) return;
  const badges = parseBadges(d.badges);
  const tkey = dealTypeKey(d);
  const rows = [];
  rows.push(`<img src="${escapeHtml(d.image_url || d.image_backup || "")}" alt="" class="w-full h-44 object-contain bg-slate-50 rounded-lg border border-slate-100 mb-3" onerror="this.style.display='none'">`);
  rows.push(`<h4 class="font-bold text-slate-900 text-sm leading-snug mb-2">${escapeHtml(d.title || "")}</h4>`);
  if (d.blurb) rows.push(`<p class="text-xs text-slate-600 mb-3">${escapeHtml(cleanBlurb(d.blurb))}</p>`);
  const chips = [];
  chips.push(`<span class="sd-type t-${tkey}">${escapeHtml(TYPE_CHIP[tkey])}</span>`);
  if (+d.bought > 0) chips.push(`<span class="sd-demand">${ICONS.bars}<span>${fmtBought(d.bought)} bought</span><span class="sd-demand-sub">in 30 days</span></span>`);
  badges.forEach(b => chips.push(`<span class="text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-1 rounded">${escapeHtml(b)}</span>`));
  rows.push(`<div class="flex flex-wrap items-center gap-1.5 mb-3">${chips.join("")}</div>`);
  const facts = [];
  if (+d.rating > 0) facts.push(`Rating: ${d.rating}★ (${Number(d.ratings_count || 0).toLocaleString()} reviews)`);
  else if (+d.ratings_count > 0) facts.push(`${Number(d.ratings_count).toLocaleString()} ratings`);
  const exp = formatExpiry(d.expiry_date, d.expiry_hint); if (exp) facts.push(exp);
  if (d.merchant) facts.push(`Sold by: ${escapeHtml(d.merchant)}`);
  if (d.source_site) facts.push(`Sourced from: ${escapeHtml(d.source_site)}`);
  if (facts.length) rows.push(`<ul class="text-xs text-slate-600 space-y-1 mb-1">${facts.map(f => `<li>• ${f}</li>`).join("")}</ul>`);
  $("details-body").innerHTML = rows.join("");
  const m = $("details-modal"); m.classList.remove("hidden"); m.classList.add("flex");
}
function closeDetails() { const m = $("details-modal"); m.classList.add("hidden"); m.classList.remove("flex"); }

/* ---------- interactions ---------- */
function handleUpvote(id, btn) {
  if (votedDeals.has(id)) return;
  votedDeals.add(id); localStorage.setItem("votedDeals", JSON.stringify([...votedDeals]));
  const countSpan = btn.querySelector(".vote-count");
  countSpan.textContent = parseInt(countSpan.textContent) + 1;
  btn.classList.remove("text-slate-500", "hover:text-blue-600", "hover:bg-slate-100");
  btn.classList.add("text-blue-600", "bg-blue-50");
  fetch(`${WORKER_URL}/api/deals/like`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ deal_id: id, session: sdSession }) })
    .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); })
    .catch(() => {
      votedDeals.delete(id); localStorage.setItem("votedDeals", JSON.stringify([...votedDeals]));
      countSpan.textContent = Math.max(0, parseInt(countSpan.textContent) - 1);
      btn.classList.add("text-slate-500", "hover:text-blue-600", "hover:bg-slate-100");
      btn.classList.remove("text-blue-600", "bg-blue-50");
      showToast("Couldn't save your like. Try again.", true);
    });
}
async function copyCode(btn) {
  const code = btn.dataset.code || "";
  const ok = await copyText(code);
  if (!ok) { showToast("Failed to copy code.", true); return; }
  btn.textContent = "Copied!"; btn.classList.remove("bg-slate-800", "hover:bg-slate-700"); btn.classList.add("bg-green-600");
  setTimeout(() => { btn.textContent = "Copy"; btn.classList.remove("bg-green-600"); btn.classList.add("bg-slate-800", "hover:bg-slate-700"); }, 2000);
  showToast(`Code "${code}" copied!`);
}
function openShareModal(id) {
  const deal = dealsById.get(id);
  const modal = $("share-modal"); modal.dataset.dealId = id;
  $("share-title").textContent = deal ? deal.title : "Share this deal";
  const url = `${WORKER_URL}/s/${encodeURIComponent(id)}`;
  $("share-url").value = url;
  modal.classList.remove("hidden"); modal.classList.add("flex");
  $("share-url").select(); copyText(url).then(setShareCopyState);
}
function setShareCopyState(ok) {
  const btn = $("share-copy");
  if (ok) { btn.textContent = "Copied ✓"; btn.classList.remove("bg-blue-600", "hover:bg-blue-700"); btn.classList.add("bg-green-600"); setTimeout(() => { btn.textContent = "Copy"; btn.classList.remove("bg-green-600"); btn.classList.add("bg-blue-600", "hover:bg-blue-700"); }, 2000); }
  else btn.textContent = "Copy";
}
function closeShareModal() { const m = $("share-modal"); m.classList.add("hidden"); m.classList.remove("flex"); }
function openReportPage(id, asin) { window.open(`report.html?id=${encodeURIComponent(id)}&asin=${encodeURIComponent(asin)}`, "_blank", "width=500,height=680"); }
function trackClick(id) { beacon({ deal_id: id, type: "click" }); }
function beacon(payload) {
  const data = JSON.stringify(payload); const endpoint = `${WORKER_URL}/api/analytics`;
  if (navigator.sendBeacon) navigator.sendBeacon(endpoint, data);
  else fetch(endpoint, { method: "POST", body: data, keepalive: true }).catch(() => {});
}
function highlightDeal() {
  if (!location.hash.startsWith("#deal-")) return;
  const id = location.hash.slice(6);
  const el = document.getElementById(`deal-${id}`); if (!el) return;
  setTimeout(() => { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("deal-highlight"); setTimeout(() => el.classList.remove("deal-highlight"), 2000); }, 300);
}
async function copyText(text) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (_) {}
  try { const ta = document.createElement("textarea"); ta.value = text; ta.style.cssText = "position:fixed;opacity:0;"; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; } catch (_) { return false; }
}
function fmtMoney(n) { const v = Number(n); return Number.isFinite(v) && n != null && n !== "" ? `$${v.toFixed(2)}` : ""; }
function showToast(message, isError = false) {
  const container = $("toast-container");
  const toast = document.createElement("div");
  toast.className = `max-w-xs px-4 py-3 rounded-lg shadow-lg text-xs font-medium text-white transform transition-all duration-300 translate-y-10 opacity-0 ${isError ? "bg-red-600" : "bg-slate-900"}`;
  toast.textContent = message; container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.remove("translate-y-10", "opacity-0"));
  setTimeout(() => { toast.classList.add("translate-y-10", "opacity-0"); setTimeout(() => toast.remove(), 300); }, 3000);
}
function escapeHtml(str) { return String(str ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c])); }
