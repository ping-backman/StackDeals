// app.js
const WORKER_URL = "https://your-worker-url.workers.dev"; // REPLACE WITH YOUR ACTUAL WORKER URL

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
    card.className = "bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow duration-200 flex flex-col overflow-hidden";
    
    // 1. Top Row: Badge + Actions
    const badgeHtml = deal.badge ? `<span class="bg-red-100 text-red-700 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md">${escapeHtml(deal.badge)}</span>` : '';
    
    // 2. Media Area
    const imageHtml = deal.image_url 
      ? `<img src="${escapeHtml(deal.image_url)}" alt="${escapeHtml(deal.title)}" class="w-full aspect-[4/3] object-contain bg-gray-50 p-4" loading="lazy" />`
      : `<div class="w-full aspect-[4/3] bg-gray-100 flex items-center justify-center text-gray-400 text-sm">No Image</div>`;

    // 3. Price Block & Savings
    const savingsHtml = (deal.saved_amount && deal.discount_pct) 
      ? `<span class="bg-green-100 text-green-800 text-xs font-semibold px-2 py-1 rounded-full">Save $${deal.saved_amount} • ${deal.discount_pct}% OFF</span>` 
      : '';

    // 4. Coupon Chip (if applicable)
    let couponHtml = '';
    if (deal.has_coupon || deal.promo_code || deal.clip_coupon_text) {
      const code = deal.promo_code ? `Code: ${escapeHtml(deal.promo_code)}` : escapeHtml(deal.clip_coupon_text);
      const copyAction = deal.promo_code ? `copyToClipboard('${escapeHtml(deal.promo_code)}')` : '';
      const cursor = deal.promo_code ? 'cursor-pointer hover:bg-blue-50' : 'cursor-default';
      
      couponHtml = `
        <button onclick="${copyAction}" class="w-full mt-2 flex items-center justify-center gap-1 bg-gray-100 border border-dashed border-gray-300 text-gray-700 text-xs font-medium py-1.5 px-3 rounded-md transition-colors ${cursor}">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
          ${code}
        </button>
      `;
    }

    // 5. Footer Bar
    const hasVoted = votedDeals.has(deal.id);
    const upvoteClass = hasVoted ? 'text-blue-600 bg-blue-50' : 'text-gray-500 hover:text-blue-600 hover:bg-gray-100';
    const expiryHtml = deal.expiry_hint ? `<span class="text-xs text-gray-500 flex items-center gap-1"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>${escapeHtml(deal.expiry_hint)}</span>` : '';

    const targetUrl = deal.clean_amazon_url || deal.source_url || '#';

    card.innerHTML = `
      <div class="p-3 flex items-center justify-between border-b border-gray-100">
        ${badgeHtml}
        <div class="flex items-center gap-2">
          <button onclick="shareDeal('${deal.id}')" class="text-gray-400 hover:text-blue-600 transition-colors p-1" title="Share Deal">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
          </button>
          <button onclick="openReportPage('${deal.id}', '${deal.asin || ''}')" class="text-gray-400 hover:text-red-600 transition-colors p-1" title="Report Dead Deal">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
          </button
        </div>
      </div>
      
      <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" class="block" onclick="trackClick('${deal.id}')">
        ${imageHtml}
      </a>

      <div class="p-4 flex flex-col flex-grow">
        <div class="text-xs font-medium text-blue-600 mb-1">${escapeHtml(deal.category || 'General')}</div>
        <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" class="block mb-3" onclick="trackClick('${deal.id}')">
          <h3 class="text-sm font-semibold text-gray-900 leading-snug line-clamp-2 hover:text-blue-600 transition-colors">${escapeHtml(deal.title)}</h3>
        </a>

        <div class="mt-auto space-y-3">
          <div class="flex items-baseline gap-2 flex-wrap">
            <span class="text-2xl font-bold text-gray-900">$${Number(deal.sale_price).toFixed(2)}</span>
            ${deal.regular_price ? `<span class="text-sm text-gray-400 line-through">$${Number(deal.regular_price).toFixed(2)}</span>` : ''}
          </div>
          ${savingsHtml}
          ${couponHtml}
       9</div>

      <div class="px-4 py-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
        <button onclick="handleUpvote('${deal.id}', this)" class="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-colors ${upvoteClass}" data-deal-id="${deal.id}">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3.293 9.707a1 1 0 010-1.414l6-6a1 1 0 011.414 0l6 6a1 1 0 01-1.414 1.414L11 5.414V17a1 1 0 11-2 0V5.414L4.707 9.707a1 1 0 01-1.414 0z" clip-rule="evenodd" /></svg>
          <span class="vote-count">${deal.upvotes || 0}</span>
        </button>
        
        ${expiryHtml}

        <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" onclick="trackClick('${deal.id}')" class="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-lg transition-colors shadow-sm">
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
  btn.classList.remove('text-gray-500', 'hover:text-blue-600', 'hover:bg-gray-100');
  btn.classList.add('text-blue-600', 'bg-blue-50');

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
  // Use sendBeacon for reliable outbound click tracking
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
  }, { threshold: 0.5 }); // Trigger when 50% of the card is visible
  
  observer.observe(element);
}

function handleSharedLinkHighlight() {
  if (window.location.hash) {
    const dealId = window.location.hash.replace('#deal-', '');
    const element = document.getElementById(`deal-${dealId}`);
    if (element) {
      // Wait for render, then scroll and highlight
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
  
  // Animate in
  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-10', 'opacity-0');
  });

  // Remove after 3 seconds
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