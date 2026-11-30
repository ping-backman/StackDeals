// app.js
const WORKER_URL = "https://api2.getstackdeals.xyz"; // NO trailing slash

// State
let dealsData = [];
const votedDeals = new Set(JSON.parse(localStorage.getItem('votedDeals') || '[]'));

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  await fetchDeals();
  handleSharedLinkHighlight();
});

async function fetchDeals() {
  try {
    const res = await fetch(`${WORKER_URL}/api/deals/public`);
    if (!res.ok) throw new Error('Failed to fetch deals');
    const data = await res.json();
    
    dealsData = data.deals || [];
    document.getElementById('last-updated').textContent = 
      `Last updated: ${new Date(data.updated_at).toLocaleTimeString()}`;
    
    renderDeals();
  } catch (err) {
    console.error('Error fetching deals:', err);
    document.getElementById('deals-grid').innerHTML = `
      <div class="col-span-full text-center py-20 text-red-600">
        <p class="font-semibold">Failed to load deals.</p>
        <p class="text-sm text-gray-500">Please check your connection and try again.</p>
      </div>
    `;
  }
}

function renderDeals() {
  const grid = document.getElementById('deals-grid');
  grid.innerHTML = '';

  if (dealsData.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-20 text-gray-500">No active deals found. Check back soon!</div>`;
    return;
  }

  dealsData.forEach(deal => {
    const card = document.createElement('article');
    card.id = `deal-${deal.id}`;
    // Enforce full height and flex column so all cards align perfectly at the bottom
    card.className = "bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col overflow-hidden h-full";
    
    const targetUrl = deal.clean_amazon_url || deal.source_url || '#';

    // 1. Header: Badges (Left) + Actions (Right)
    const badgesHtml = `
      <div class="flex flex-col gap-1">
        ${deal.category ? `<span class="text-[10px] font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md w-fit">${escapeHtml(deal.category)}</span>` : ''}
        ${deal.badge ? `<span class="text-[10px] font-bold uppercase tracking-wider text-red-700 bg-red-50 px-2 py-0.5 rounded-md w-fit">${escapeHtml(deal.badge)}</span>` : ''}
      </div>
    `;
    
    const actionsHtml = `
      <div class="flex items-center gap-1 shrink-0">
        <button onclick="shareDeal('${deal.id}')" class="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-colors" title="Share Deal">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
        </button>
        <button onclick="openReportPage('${deal.id}', '${deal.asin || ''}')" class="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors" title="Report Dead Deal">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
        </button>
      </div>
    `;

    // 2. Image Area (with robust fallback)
    let imageHtml = '';
    if (deal.image_url) {
      imageHtml = `
        <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" class="block relative group" onclick="trackClick('${deal.id}')">
          <img src="${escapeHtml(deal.image_url)}" alt="${escapeHtml(deal.title)}" 
               class="w-full h-48 object-contain bg-gray-50 p-4 group-hover:bg-gray-100 transition-colors" 
               loading="lazy" 
               onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
          <div class="hidden w-full h-48 bg-gray-100 items-center justify-center text-gray-400 text-sm flex-col gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            <span>No Image Available</span>
          </div>
        </a>`;
    } else {
      imageHtml = `
        <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" class="block" onclick="trackClick('${deal.id}')">
          <div class="w-full h-48 bg-gray-100 flex items-center justify-center text-gray-400 text-sm flex-col gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            <span>No Image Available</span>
          </div>
        </a>`;
    }

    // 3. Body Content
    const savingsHtml = (deal.saved_amount && deal.discount_pct) 
      ? `<span class="inline-flex items-center bg-green-100 text-green-800 text-xs font-bold px-2 py-1 rounded-md">Save $${deal.saved_amount} • ${deal.discount_pct}% OFF</span>` 
      : '';

    let couponHtml = '';
    if (deal.has_coupon || deal.promo_code || deal.clip_coupon_text) {
      const code = deal.promo_code ? `Code: ${escapeHtml(deal.promo_code)}` : escapeHtml(deal.clip_coupon_text);
      const copyAction = deal.promo_code ? `copyToClipboard('${escapeHtml(deal.promo_code)}')` : '';
      const cursor = deal.promo_code ? 'cursor-pointer hover:bg-blue-50 hover:border-blue-300' : 'cursor-default';
      
      couponHtml = `
        <button onclick="${copyAction}" class="w-full mt-2 flex items-center justify-center gap-1.5 bg-gray-50 border border-dashed border-gray-300 text-gray-700 text-xs font-semibold py-2 px-3 rounded-lg transition-colors ${cursor}">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
          ${code}
        </button>
      `;
    }

    // 4. Footer Bar
    const hasVoted = votedDeals.has(deal.id);
    const upvoteClass = hasVoted ? 'text-blue-600 bg-blue-50 border-blue-200' : 'text-gray-500 hover:text-blue-600 hover:bg-gray-50 border-gray-200';
    const expiryHtml = deal.expiry_hint ? `<span class="text-[11px] text-gray-500 flex items-center gap-1"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>${escapeHtml(deal.expiry_hint)}</span>` : '';

    card.innerHTML = `
      <div class="px-4 pt-4 pb-2 flex items-start justify-between gap-2 border-b border-gray-100">
        ${badgesHtml}
        ${actionsHtml}
      </div>
      
      ${imageHtml}

      <div class="p-4 flex flex-col flex-grow">
        <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" class="block mb-3 group" onclick="trackClick('${deal.id}')">
          <h3 class="text-sm font-semibold text-gray-900 leading-snug line-clamp-2 group-hover:text-blue-600 transition-colors">${escapeHtml(deal.title)}</h3>
        </a>

        <div class="mt-auto space-y-3">
          <div class="flex items-baseline gap-2 flex-wrap">
            <span class="text-2xl font-bold text-gray-900">$${Number(deal.sale_price).toFixed(2)}</span>
            ${deal.regular_price ? `<span class="text-sm text-gray-400 line-through">$${Number(deal.regular_price).toFixed(2)}</span>` : ''}
          </div>
          ${savingsHtml}
          ${couponHtml}
        </div>
      </div>

      <div class="px-4 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-3">
        <button onclick="handleUpvote('${deal.id}', this)" class="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${upvoteClass}" data-deal-id="${deal.id}">
          <!-- Thumbs Up Icon -->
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
    
    // Setup Intersection Observer for impression tracking
    setupImpressionTracking(card, deal.id);
  });
}

// --- Interaction Handlers ---

function handleUpvote(dealId, btn) {
  if (votedDeals.has(dealId)) return; // Prevent spam
  
  // Optimistic UI update
  votedDeals.add(dealId);
  localStorage.setItem('votedDeals', JSON.stringify(Array.from(votedDeals)));
  
  const countSpan = btn.querySelector('.vote-count');
  countSpan.textContent = parseInt(countSpan.textContent) + 1;
  btn.classList.remove('text-gray-500', 'hover:text-blue-600', 'hover:bg-gray-50', 'border-gray-200');
  btn.classList.add('text-blue-600', 'bg-blue-50', 'border-blue-200');

  // Send to Worker
  fetch(`${WORKER_URL}/api/deals/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deal_id: dealId })
  }).catch(err => console.error('Upvote failed:', err));
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast(`Code "${text}" copied to clipboard!`);
  }).catch(err => {
    console.error('Copy failed:', err);
    showToast('Failed to copy code.', true);
  });
}

function shareDeal(dealId) {
  const url = `${window.location.origin}${window.location.pathname}#deal-${dealId}`;
  navigator.clipboard.writeText(url).then(() => {
    showToast('Deal link copied to clipboard!');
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
        observer.unobserve(element); // Only track once per session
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
  toast.className = `px-4 py-3 rounded-lg shadow-lg text-sm font-medium text-white transform transition-all duration-300 translate-y-10 opacity-0 ${isError ? 'bg-red-600' : 'bg-gray-900'}`;
  toast.textContent = message;
  
  container.appendChild(toast);
  
  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-10', 'opacity-0');
  });

  setTimeout(() => {
    toast.classList.add('translate-y-10', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function escapeHtml(unsafe) {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
