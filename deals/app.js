// app.js
const WORKER_URL = "https://api2.getstackdeals.xyz"; // NO trailing slash

// State
let allDeals = [];
let activeCategory = "All";
let searchQuery = "";
const votedDeals = new Set(JSON.parse(localStorage.getItem('votedDeals') || '[]'));

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  await fetchDeals();
  handleSharedLinkHighlight();
  
  // Search listener
  document.getElementById('search-input').addEventListener('input', (e) => {
    searchQuery = e.target.value.toLowerCase().trim();
    renderDeals();
  });
});

async function fetchDeals() {
  try {
    const res = await fetch(`${WORKER_URL}/api/deals/public`);
    if (!res.ok) throw new Error('Failed to fetch deals');
    const data = await res.json();
    
    allDeals = data.deals || [];
    document.getElementById('last-updated').textContent = 
      `Updated ${new Date(data.updated_at).toLocaleTimeString()}`;
    
    renderCategoryPills();
    renderDeals();
  } catch (err) {
    console.error('Error fetching deals:', err);
    document.getElementById('deals-grid').innerHTML = `
      <div class="col-span-full text-center py-20 text-red-600">
        <p class="font-semibold">Failed to load deals.</p>
        <p class="text-sm text-slate-500">Please check your connection and try again.</p>
      </div>
    `;
  }
}

function renderCategoryPills() {
  const container = document.getElementById('category-pills');
  // Keep the "All Deals" button, clear the rest
  container.innerHTML = `<button class="category-btn active shrink-0" data-cat="All">All Deals</button>`;
  
  // Extract unique categories
  const categories = [...new Set(allDeals.map(d => d.category).filter(Boolean))].sort();
  
  categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'category-btn shrink-0';
    btn.dataset.cat = cat;
    btn.textContent = cat;
    container.appendChild(btn);
  });

  // Add click listeners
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
  
  // Filter deals
  let filtered = allDeals;
  if (activeCategory !== "All") {
    filtered = filtered.filter(d => d.category === activeCategory);
  }
  if (searchQuery) {
    filtered = filtered.filter(d => 
      (d.title && d.title.toLowerCase().includes(searchQuery)) ||
      (d.promo_code && d.promo_code.toLowerCase().includes(searchQuery)) ||
      (d.category && d.category.toLowerCase().includes(searchQuery))
    );
  }

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-20 text-slate-500">No deals match your filters right now.</div>`;
    return;
  }

  grid.innerHTML = '';

  filtered.forEach(deal => {
    const card = document.createElement('article');
    card.id = `deal-${deal.id}`;
    card.className = "bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col overflow-hidden h-full";
    
    const targetUrl = deal.clean_amazon_url || deal.source_url || '#';

    // 1. Image Area (Fixes the squeezed/margin issue)
    let imageHtml = '';
    if (deal.image_url) {
      imageHtml = `
        <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" class="block bg-slate-50 rounded-t-xl p-4 h-48 flex items-center justify-center overflow-hidden group" onclick="trackClick('${deal.id}')">
          <img src="${escapeHtml(deal.image_url)}" alt="${escapeHtml(deal.title)}" 
               class="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300" 
               loading="lazy" 
               onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
          <div class="hidden w-full h-full items-center justify-center text-slate-400 text-sm flex-col gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            <span>No Image</span>
          </div>
        </a>`;
    } else {
      imageHtml = `
        <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" class="block bg-slate-50 rounded-t-xl p-4 h-48 flex items-center justify-center" onclick="trackClick('${deal.id}')">
          <div class="text-slate-400 text-sm flex flex-col items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            <span>No Image Available</span>
          </div>
        </a>`;
    }

    // 2. Pricing & Discount Badge
    const pct = deal.discount_pct ? `${Math.round(deal.discount_pct)}% OFF` : '';
    const priceHtml = `
      <div class="flex items-baseline gap-2 flex-wrap">
        <span class="text-2xl font-extrabold text-slate-900">$${Number(deal.sale_price).toFixed(2)}</span>
        ${deal.regular_price ? `<span class="text-sm text-slate-400 line-through">$${Number(deal.regular_price).toFixed(2)}</span>` : ''}
        ${pct ? `<span class="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-100">${pct}</span>` : ''}
      </div>
    `;

    // 3. Promo Code Box (Dashed border style)
    let couponHtml = '';
    if (deal.promo_code) {
      couponHtml = `
        <div class="bg-slate-50 border border-dashed border-slate-300 rounded-lg p-2 flex justify-between items-center gap-2 mt-2">
          <span class="font-mono text-sm font-bold text-slate-700 truncate">${escapeHtml(deal.promo_code)}</span>
          <button onclick="copyToClipboard('${escapeHtml(deal.promo_code)}', this)" class="bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold px-3 py-1.5 rounded-md shrink-0 transition-colors">Copy</button>
        </div>
      `;
    } else if (deal.clip_coupon_text) {
      couponHtml = `
        <div class="bg-green-50 border border-green-200 rounded-lg p-2 text-xs font-semibold text-green-800 text-center mt-2">
          🎟️ ${escapeHtml(deal.clip_coupon_text)}
        </div>
      `;
    }

    // 4. Footer Bar
    const hasVoted = votedDeals.has(deal.id);
    const upvoteClass = hasVoted ? 'text-blue-600 bg-blue-50 border-blue-200' : 'text-slate-500 hover:text-blue-600 hover:bg-slate-50 border-slate-200';
    const expiryHtml = deal.expiry_hint ? `<span class="text-[11px] text-slate-500 flex items-center gap-1"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>${escapeHtml(deal.expiry_hint)}</span>` : '';

    card.innerHTML = `
      ${imageHtml}

      <div class="p-4 flex flex-col flex-grow gap-3">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">${escapeHtml(deal.category || 'General')}</span>
          <div class="flex items-center gap-1 shrink-0">
            <button onclick="shareDeal('${deal.id}')" class="p-1 text-slate-400 hover:text-blue-600 transition-colors" title="Share Deal">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
            </button>
            <button onclick="openReportPage('${deal.id}', '${deal.asin || ''}')" class="p-1 text-slate-400 hover:text-red-600 transition-colors" title="Report Dead Deal">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
            </button>
          </div>
        </div>

        <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" class="block group" onclick="trackClick('${deal.id}')">
          <h3 class="text-sm font-semibold text-slate-800 leading-snug line-clamp-2 group-hover:text-blue-600 transition-colors">${escapeHtml(deal.title)}</h3>
        </a>

        <div class="mt-auto">
          ${priceHtml}
          ${couponHtml}
        </div>
      </div>

      <div class="px-4 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between gap-3">
        <button onclick="handleUpvote('${deal.id}', this)" class="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${upvoteClass}" data-deal-id="${deal.id}">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
            <path d="M2 10.5a1.5 1.5 0 113 0v6a1.5 1.5 0 01-3 0v-6zM6 10.333v5.43a2 2 0 001.106 1.79l.05.025A4 4 0 008.943 18h5.416a2 2 0 001.962-1.608l1.2-6A2 2 0 0015.56 8H12V4a2 2 0 00-2-2 1 1 0 00-1 1v.667a4 4 0 01-.8 2.4L6.8 7.933a4 4 0 00-.8 2.4z" />
          </svg>
          <span class="vote-count">${deal.upvotes || 0}</span>
        </button>
        
        <div class="flex-1 flex justify-end">
          ${expiryHtml}
        </div>

        <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" onclick="trackClick('${deal.id}')" class="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-lg transition-colors shadow-sm whitespace-nowrap">
          Get Deal
        </a>
      </div>
    `;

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
  btn.classList.remove('text-slate-500', 'hover:text-blue-600', 'hover:bg-slate-50', 'border-slate-200');
  btn.classList.add('text-blue-600', 'bg-blue-50', 'border-blue-200');

  fetch(`${WORKER_URL}/api/deals/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deal_id: dealId })
  }).catch(err => console.error('Upvote failed:', err));
}

function copyToClipboard(text, btn) {
  navigator.clipboard.writeText(text).then(() => {
    const originalText = btn.textContent;
    btn.textContent = "Copied!";
    btn.classList.add('bg-green-600');
    btn.classList.remove('bg-slate-800');
    setTimeout(() => { 
      btn.textContent = originalText; 
      btn.classList.remove('bg-green-600');
      btn.classList.add('bg-slate-800');
    }, 2000);
    showToast(`Code "${text}" copied!`);
  }).catch(err => {
    showToast('Failed to copy code.', true);
  });
}

function shareDeal(dealId) {
  const url = `${window.location.origin}${window.location.pathname}#deal-${dealId}`;
  navigator.clipboard.writeText(url).then(() => showToast('Deal link copied!'));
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
  toast.className = `px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white transform transition-all duration-300 translate-y-10 opacity-0 ${isError ? 'bg-red-600' : 'bg-slate-900'}`;
  toast.textContent = message;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.remove('translate-y-10', 'opacity-0'));
  setTimeout(() => {
    toast.classList.add('translate-y-10', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function escapeHtml(unsafe) {
  if (!unsafe) return '';
  return unsafe.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}
