// app.js
const WORKER_URL = "https://api2.getstackdeals.xyz"; // NO trailing slash

let allDeals = [];
let activeCategory = "All";
const votedDeals = new Set(JSON.parse(localStorage.getItem('votedDeals') || '[]'));

document.addEventListener('DOMContentLoaded', async () => {
  await fetchDeals();
  handleSharedLinkHighlight();
});

async function fetchDeals() {
  try {
    const res = await fetch(`${WORKER_URL}/api/deals/public`);
    if (!res.ok) throw new Error('Failed to fetch deals');
    const data = await res.json();
    
    allDeals = data.deals || [];
    document.getElementById('last-updated').textContent = 
      `Updated: ${new Date(data.updated_at).toLocaleString()}`;
    
    renderCategoryPills();
    renderDeals();
  } catch (err) {
    console.error('Error fetching deals:', err);
    document.getElementById('deals-grid').innerHTML = `
      <div class="col-span-full text-center py-20 text-red-600">
        <p class="font-semibold">Failed to load deals.</p>
      </div>
    `;
  }
}

function renderCategoryPills() {
  const container = document.getElementById('category-pills');
  container.innerHTML = `<button class="category-btn active shrink-0" data-cat="All">All Deals</button>`;
  
  const categories = [...new Set(allDeals.map(d => d.category).filter(Boolean))].sort();
  categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'category-btn shrink-0';
    btn.dataset.cat = cat;
    btn.textContent = cat;
    container.appendChild(btn);
  });

  container.querySelectorAll('.category-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat;
      container.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderDeals();
    });
  });
}

function renderDeals() {
  const grid = document.getElementById('deals-grid');
  let filtered = activeCategory === "All" ? allDeals : allDeals.filter(d => d.category === activeCategory);

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-20 text-slate-500">No deals match your filters right now.</div>`;
    return;
  }

  grid.innerHTML = '';

  filtered.forEach(deal => {
    const card = document.createElement('article');
    card.id = `deal-${deal.id}`;
    // Strict compact card layout
    card.className = "bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col h-full shadow-sm hover:shadow-md transition-shadow duration-200";
    
    const targetUrl = deal.clean_amazon_url || deal.source_url || '#';
    const isDead = deal.is_dead === 1 || deal.dead_reports >= 3;

    // a) Category & b) Image (touching inner margins, minimal padding)
    let imageHtml = `
      <div class="relative bg-white h-40 flex items-center justify-center p-3 border-b border-slate-100">
        <span class="absolute top-2 left-2 bg-slate-800 text-white text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wide z-10 shadow-sm">
          ${escapeHtml(deal.category || 'Deal')}
        </span>
        ${isDead ? `<span class="absolute top-2 right-2 bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded uppercase z-10 shadow-sm">EXPIRED</span>` : ''}
        
        ${deal.image_url ? `
          <img src="${escapeHtml(deal.image_url)}" alt="${escapeHtml(deal.title)}" 
               class="max-h-full max-w-full object-contain" loading="lazy" 
               onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
          <div class="hidden absolute inset-0 items-center justify-center text-slate-400 text-xs flex-col gap-1">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            <span>No Image</span>
          </div>
        ` : `
          <div class="flex flex-col items-center justify-center text-slate-400 text-xs gap-1">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            <span>No Image Available</span>
          </div>
        `}
      </div>
    `;

    // c) Title
    const titleHtml = `<h3 class="text-sm font-semibold text-slate-900 leading-tight line-clamp-2 px-3 pt-3">${escapeHtml(deal.title)}</h3>`;

    // d) Amounts: Sale (black), Reg (strike), Save (green), % (amber)
    const pct = deal.discount_pct ? `${Math.round(deal.discount_pct)}% OFF` : '';
    const saveText = deal.saved_amount ? `Save $${Number(deal.saved_amount).toFixed(2)}` : '';
    
    const pricingHtml = `
      <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1 px-3 mt-2">
        <span class="text-xl font-extrabold text-slate-900">$${Number(deal.sale_price).toFixed(2)}</span>
        ${deal.regular_price ? `<span class="text-xs text-slate-400 line-through">$${Number(deal.regular_price).toFixed(2)}</span>` : ''}
        ${saveText ? `<span class="text-xs font-bold text-green-600">${saveText}</span>` : ''}
        ${pct ? `<span class="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded">${pct}</span>` : '' }
      </div>
    `;

    // e) Code (tightly between pricing and CTA)
    let codeHtml = '';
    if (deal.promo_code) {
      codeHtml = `
        <div class="mx-3 mt-3 bg-slate-50 border border-dashed border-slate-300 rounded-md p-1.5 flex justify-between items-center gap-2">
          <span class="font-mono text-xs font-bold text-slate-700 truncate pl-1">${escapeHtml(deal.promo_code)}</span>
          <button onclick="copyCode('${escapeHtml(deal.promo_code)}', this)" class="bg-slate-800 text-white text-[10px] font-bold px-2.5 py-1 rounded hover:bg-slate-700 transition-colors shrink-0">Copy</button>
        </div>
      `;
    } else if (deal.clip_coupon_text) {
      codeHtml = `
        <div class="mx-3 mt-3 bg-green-50 border border-green-200 rounded-md p-1.5 text-center">
          <span class="text-[11px] font-bold text-green-800">🎟️ ${escapeHtml(deal.clip_coupon_text)}</span>
        </div>
      `;
    }

    // Expiry hint (subtle, above CTA)
    const expiryHtml = deal.expiry_hint ? `<div class="px-3 mt-2 text-[11px] text-slate-500 flex items-center gap-1"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>${escapeHtml(deal.expiry_hint)}</div>` : '';

    // f) CTA (Full width)
    const ctaHtml = `
      <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" onclick="trackClick('${deal.id}')" class="block w-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold py-2.5 text-center mt-3 transition-colors">
        Get Deal on Amazon
      </a>
    `;

    // g) Engagement (Small height bar below CTA)
    const hasVoted = votedDeals.has(deal.id);
    const upvoteClass = hasVoted ? 'text-blue-600 bg-blue-50' : 'text-slate-500 hover:text-blue-600 hover:bg-slate-100';
    
    const engagementHtml = `
      <div class="bg-slate-50 border-t border-slate-100 px-3 py-2 flex items-center justify-between text-xs mt-auto">
        <button onclick="handleUpvote('${deal.id}', this)" class="flex items-center gap-1 font-semibold px-2 py-1 rounded transition-colors ${upvoteClass}" data-deal-id="${deal.id}">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor"><path d="M2 10.5a1.5 1.5 0 113 0v6a1.5 1.5 0 01-3 0v-6zM6 10.333v5.43a2 2 0 001.106 1.79l.05.025A4 4 0 008.943 18h5.416a2 2 0 001.962-1.608l1.2-6A2 2 0 0015.56 8H12V4a2 2 0 00-2-2 1 1 0 00-1 1v.667a4 4 0 01-.8 2.4L6.8 7.933a4 4 0 00-.8 2.4z" /></svg>
          <span class="vote-count">${deal.upvotes || 0}</span>
        </button>
        
        <button onclick="shareDeal('${deal.id}')" class="flex items-center gap-1 font-semibold text-slate-500 hover:text-blue-600 transition-colors px-2 py-1 rounded hover:bg-slate-100">
          Share
        </button>
        
        <button onclick="openReportPage('${deal.id}', '${deal.asin || ''}')" class="flex items-center gap-1 font-semibold text-slate-500 hover:text-red-600 transition-colors px-2 py-1 rounded hover:bg-slate-100" title="Report expired code or price jump">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
        </button>
      </div>
    `;

    card.innerHTML = imageHtml + titleHtml + pricingHtml + codeHtml + expiryHtml + ctaHtml + engagementHtml;
    grid.appendChild(card);
    setupImpressionTracking(card, deal.id);
  });
}

// --- Interaction Handlers ---

function handleUpvote(dealId, btn) {
  if (votedDeals.has(dealId)) return;
  votedDeals.add(dealId);
  localStorage.setItem('votedDeals', JSON.stringify(Array.from(votedDeals)));
  
  const countSpan = btn.querySelector('.vote-count');
  countSpan.textContent = parseInt(countSpan.textContent) + 1;
  btn.classList.remove('text-slate-500', 'hover:text-blue-600', 'hover:bg-slate-100');
  btn.classList.add('text-blue-600', 'bg-blue-50');

  fetch(`${WORKER_URL}/api/deals/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deal_id: dealId })
  }).catch(err => console.error('Upvote failed:', err));
}

function copyCode(text, btn) {
  navigator.clipboard.writeText(text).then(() => {
    const originalText = btn.textContent;
    btn.textContent = "Copied!";
    btn.classList.remove('bg-slate-800', 'hover:bg-slate-700');
    btn.classList.add('bg-green-600');
    setTimeout(() => { 
      btn.textContent = originalText; 
      btn.classList.remove('bg-green-600');
      btn.classList.add('bg-slate-800', 'hover:bg-slate-700');
    }, 2000);
    showToast(`Code "${text}" copied!`);
  }).catch(() => showToast('Failed to copy code.', true));
}

function shareDeal(dealId) {
  const url = `${window.location.origin}${window.location.pathname}#deal-${dealId}`;
  navigator.clipboard.writeText(url).then(() => {
    // Show a toast that explicitly displays the link so the user knows what was copied
    showToast(`Link copied: ${url}`);
  });
}

function openReportPage(dealId, asin) {
  window.open(`report.html?id=${encodeURIComponent(dealId)}&asin=${encodeURIComponent(asin)}`, '_blank', 'width=500,height=600');
}

function trackClick(dealId) {
  const data = JSON.stringify({ deal_id: dealId, type: 'click' });
  navigator.sendBeacon(`${WORKER_URL}/api/analytics`, data);
}

function setupImpressionTracking(element, dealId) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const data = JSON.stringify({ deal_id: dealId, type: 'impression' });
        navigator.sendBeacon(`${WORKER_URL}/api/analytics`, data);
        observer.unobserve(element);
      }
    });
  }, { threshold: 0.5 });
  observer.observe(element);
}

function handleSharedLinkHighlight() {
  if (window.location.hash) {
    const dealId = window.location.hash.replace('#deal-', '');
    const element = document.getElementById(`deal-${dealId}`);
    if (element) {
      setTimeout(() => {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        element.classList.add('deal-highlight');
        setTimeout(() => element.classList.remove('deal-highlight'), 2000);
      }, 500);
    }
  }
}

function showToast(message, isError = false) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `max-w-xs px-4 py-3 rounded-lg shadow-lg text-xs font-medium text-white transform transition-all duration-300 translate-y-10 opacity-0 ${isError ? 'bg-red-600' : 'bg-slate-900'}`;
  toast.textContent = message;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.remove('translate-y-10', 'opacity-0'));
  setTimeout(() => {
    toast.classList.add('translate-y-10', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function escapeHtml(unsafe) {
  if (!unsafe) return '';
  return unsafe.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}
