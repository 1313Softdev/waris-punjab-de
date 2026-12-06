/**
 * Waris Punjab De - Official Web Application Logic
 * Real-time WebSocket + Polling, Privacy-First Voters Registry & Live Punjab News Feed
 */

// Application State
const state = {
  currentPage: 1,
  pageSize: 10, // Default 10 per page as specified
  searchQuery: '',
  selectedNewsSource: 'all',
  totalVotes: 0,
  totalPages: 1,
  wsConnected: false,
  newsArticles: []
};

// DOM Elements
const elements = {
  // Mobile Nav
  mobileMenuBtn: document.getElementById('mobile-menu-btn'),
  mobileMenu: document.getElementById('mobile-menu'),

  // Vote Form
  voteForm: document.getElementById('vote-form'),
  voterName: document.getElementById('voter-name'),
  voterPhone: document.getElementById('voter-phone'),
  voterCity: document.getElementById('voter-city'),
  voterMessage: document.getElementById('voter-message'),
  submitBtn: document.getElementById('submit-vote-btn'),
  submitBtnText: document.getElementById('submit-btn-text'),
  voteFeedback: document.getElementById('vote-feedback'),
  voteOptionLabels: document.querySelectorAll('.vote-option-label'),
  cityChips: document.querySelectorAll('.city-chip'),

  // Supporters Table & Controls
  supportersTableBody: document.getElementById('supporters-table-body'),
  pageSizeSelector: document.getElementById('page-size-selector'),
  supporterSearch: document.getElementById('supporter-search'),
  refreshSupportersBtn: document.getElementById('refresh-supporters-btn'),
  showingRange: document.getElementById('showing-range'),
  totalSupportersCount: document.getElementById('total-supporters-count'),
  paginationInfo: document.getElementById('pagination-info'),
  prevPageBtn: document.getElementById('prev-page-btn'),
  nextPageBtn: document.getElementById('next-page-btn'),
  pageNumbersContainer: document.getElementById('page-numbers-container'),

  // News Elements
  newsCardsGrid: document.getElementById('news-cards-grid'),
  newsSourceFilters: document.getElementById('news-source-filters'),
  refreshNewsBtn: document.getElementById('refresh-news-btn'),
  newsRefreshIcon: document.getElementById('news-refresh-icon'),

  // Stats & Indicators
  heroTotalVotes: document.getElementById('hero-total-votes'),
  heroSupportRate: document.getElementById('hero-support-rate'),
  heroCitiesCount: document.getElementById('hero-cities-count'),
  dbModeLabel: document.getElementById('db-mode-label'),
  toastContainer: document.getElementById('toast-container'),

  // Real-Time Visitors Counter Elements in Footer
  footerActiveVisitors: document.getElementById('footer-active-visitors'),
  footerTotalVisits: document.getElementById('footer-total-visits')
};

// Time formatting helper
function formatTimeAgo(dateString) {
  if (!dateString) return 'ਹਾਲ ਹੀ ਵਿੱਚ (Recent)';
  const date = new Date(dateString);
  const now = new Date();
  const diffSec = Math.floor((now - date) / 1000);

  if (diffSec < 60) return 'ਹੁਣੇ (Just now)';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} ਮਿੰਟ ਪਹਿਲਾਂ`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} ਘੰਟੇ ਪਹਿਲਾਂ`;
  return date.toLocaleDateString('pa-IN', { month: 'short', day: 'numeric' });
}

// Toast notification display
function showToast(message, type = 'success') {
  if (!elements.toastContainer) return;

  const toast = document.createElement('div');
  const bgClass = type === 'success' ? 'bg-emerald-950 border-emerald-500/60 text-emerald-200' : 'bg-red-950 border-red-500/60 text-red-200';
  const icon = type === 'success' ? 'check-circle' : 'alert-circle';

  toast.className = `${bgClass} border rounded-2xl px-4 py-3 shadow-2xl flex items-center gap-3 text-xs sm:text-sm max-w-sm pointer-events-auto toast-enter`;
  toast.innerHTML = `
    <i data-lucide="${icon}" class="w-5 h-5 shrink-0"></i>
    <span class="font-medium">${message}</span>
  `;

  elements.toastContainer.appendChild(toast);
  if (window.lucide) window.lucide.createIcons();

  setTimeout(() => {
    toast.classList.add('opacity-0', 'transition-opacity', 'duration-300');
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

// ==========================================
// REAL-TIME WEBSOCKET & SSE BACKUP
// ==========================================
function initRealtime() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}`;

  try {
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      state.wsConnected = true;
      if (elements.dbModeLabel) {
        elements.dbModeLabel.textContent = 'ਲਾਈਵ ਰੀਅਲ-ਟਾਈਮ (Live)';
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'NEW_VOTE') {
          handleNewVoteEvent(data.vote, data.stats);
        } else if (data.type === 'CONNECTED' && data.visitors) {
          updateVisitorsUI(data.visitors);
        } else if (data.type === 'VISITORS_UPDATE') {
          updateVisitorsUI(data);
        } else if (data.type === 'BLOG_UPDATED') {
          loadBlogPosts();
          if (adminState.token) {
            loadAdminBlogList();
          }
        } else if (data.type === 'SUPPORTERS_BULK_UPDATE') {
          if (data.stats) updateStatsUI(data.stats);
          loadSupporters({ silent: true });
        } else if (data.type === 'NEWS_UPDATED') {
          loadNews();
          if (adminState.token) loadAdminNewsList();
        } else if (data.type === 'ADS_UPDATED') {
          loadPublicAds();
        }
      } catch (e) {
        console.error('Error parsing WS message:', e);
      }
    };

    ws.onclose = () => {
      state.wsConnected = false;
      // Retry in 4 seconds
      setTimeout(initRealtime, 4000);
    };

    ws.onerror = () => {
      state.wsConnected = false;
    };
  } catch (err) {
    console.warn('WebSocket not available, relying on live polling.');
  }

  // Periodic polling fallback every 6 seconds to guarantee 100% real-time freshness
  setInterval(() => {
    fetchStats();
    fetchVisitors();
    if (state.currentPage === 1 && !state.searchQuery) {
      loadSupporters({ silent: true });
    }
  }, 6000);
}

function handleNewVoteEvent(newVote, stats) {
  // Update stats counters immediately
  if (stats) {
    updateStatsUI(stats);
  } else {
    fetchStats();
  }

  // Show subtle celebratory notification
  showToast(`☬ ਨਵੀਂ ਵੋਟ: ${newVote.name} (${newVote.city}) ਨੇ ਪੰਜਾਬ ਦੇ ਹੱਕ ਵਿੱਚ ਵੋਟ ਦਰਜ ਕੀਤੀ!`, 'success');

  // If viewing page 1 and no search query, reload table smoothly
  if (state.currentPage === 1 && !state.searchQuery) {
    loadSupporters({ silent: true });
  }
}

// ==========================================
// VOTING & OPINION POLL HANDLERS
// ==========================================
function setupVoteForm() {
  // Radio option styling listener
  elements.voteOptionLabels.forEach(label => {
    const radio = label.querySelector('input[type="radio"]');
    radio.addEventListener('change', () => {
      elements.voteOptionLabels.forEach(l => {
        l.classList.remove('selected', 'border-kesari-500', 'bg-kesari-500/10');
        l.classList.add('border-slate-700', 'bg-royal-800/50');
        const dot = l.querySelector('.radio-dot');
        if (dot) dot.classList.add('hidden');
      });

      if (radio.checked) {
        label.classList.add('selected', 'border-kesari-500', 'bg-kesari-500/10');
        label.classList.remove('border-slate-700', 'bg-royal-800/50');
        const dot = label.querySelector('.radio-dot');
        if (dot) dot.classList.remove('hidden');
      }
    });
  });

  // City suggestion chips
  elements.cityChips.forEach(chip => {
    chip.addEventListener('click', () => {
      elements.voterCity.value = chip.textContent.trim();
      elements.voterCity.focus();
    });
  });

  // Form submit listener
  elements.voteForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = elements.voterName.value.trim();
    const phone = elements.voterPhone.value.trim();
    const city = elements.voterCity.value.trim();
    const message = elements.voterMessage.value.trim();
    
    const selectedRadio = document.querySelector('input[name="vote_choice"]:checked');
    const vote_choice = selectedRadio ? selectedRadio.value : 'Yes - Independent Punjab';

    // Validation
    if (name.length < 2) {
      alert('ਕਿਰਪਾ ਕਰਕੇ ਆਪਣਾ ਪੂਰਾ ਨਾਮ ਦਰਜ ਕਰੋ। (Please enter your name)');
      elements.voterName.focus();
      return;
    }

    if (phone.replace(/\D/g, '').length < 7) {
      alert('ਕਿਰਪਾ ਕਰਕੇ ਇੱਕ ਸਹੀ ਫ਼ੋਨ ਨੰਬਰ ਦਰਜ ਕਰੋ। (Please enter a valid phone number)');
      elements.voterPhone.focus();
      return;
    }

    if (city.length < 2) {
      alert('ਕਿਰਪਾ ਕਰਕੇ ਆਪਣਾ ਸ਼ਹਿਰ ਜਾਂ ਪਿੰਡ ਦਰਜ ਕਰੋ। (Please specify your city or village)');
      elements.voterCity.focus();
      return;
    }

    // Set loading state
    elements.submitBtn.disabled = true;
    elements.submitBtnText.textContent = 'ਵੋਟ ਦਰਜ ਹੋ ਰਹੀ ਹੈ... Submitting...';

    try {
      const response = await fetch('/api/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone, // Stored safely in MySQL, NEVER displayed publicly
          city,
          vote_choice,
          message
        })
      });

      const data = await response.json();

      if (response.ok) {
        showToast('ਤੁਹਾਡੀ ਵੋਟ ਸਫਲਤਾਪੂਰਵਕ ਦਰਜ ਕਰ ਲਈ ਗਈ ਹੈ! / Your vote has been recorded!', 'success');
        elements.voteForm.reset();
        
        // Reset radio styling to default
        const defaultRadio = document.querySelector('input[name="vote_choice"][value="Yes - Independent Punjab"]');
        if (defaultRadio) {
          defaultRadio.checked = true;
          defaultRadio.dispatchEvent(new Event('change'));
        }

        // Refresh supporters list & stats
        state.currentPage = 1;
        loadSupporters();
        fetchStats();

        // Scroll to supporters list smoothly
        setTimeout(() => {
          const listSec = document.getElementById('supporters-section');
          if (listSec) listSec.scrollIntoView({ behavior: 'smooth' });
        }, 500);

      } else {
        alert(data.error || 'Failed to submit vote. Please try again.');
      }
    } catch (err) {
      console.error('Submission failed:', err);
      alert('ਨੈੱਟਵਰਕ ਸਮੱਸਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।');
    } finally {
      elements.submitBtn.disabled = false;
      elements.submitBtnText.textContent = 'ਵੋਟ ਦਰਜ ਕਰੋ / Submit Vote';
    }
  });
}

// ==========================================
// SUPPORTERS REGISTRY (FIT TO PAGE & 10 DEFAULT)
// ==========================================
async function loadSupporters(options = { silent: false }) {
  if (!options.silent) {
    elements.supportersTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-10 text-slate-400">
          <div class="inline-block animate-spin mr-2"><i data-lucide="loader-2" class="w-5 h-5 text-kesari-400"></i></div>
          ਤਾਜ਼ਾ ਸੂਚੀ ਪ੍ਰਾਪਤ ਕੀਤੀ ਜਾ ਰਹੀ ਹੈ... Loading...
        </td>
      </tr>
    `;
    if (window.lucide) window.lucide.createIcons();
  }

  const queryParams = new URLSearchParams({
    page: state.currentPage,
    limit: state.pageSize,
    search: state.searchQuery
  });

  try {
    const res = await fetch(`/api/votes?${queryParams.toString()}`);
    const data = await res.json();

    const { votes, pagination } = data;
    state.totalVotes = pagination.total;
    state.totalPages = pagination.totalPages;

    renderSupportersTable(votes, pagination);
    renderPaginationControls(pagination);
  } catch (err) {
    console.error('Error loading supporters:', err);
    elements.supportersTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-8 text-red-400">
          ਸਮਰਥਕਾਂ ਦੀ ਸੂਚੀ ਲੋਡ ਕਰਨ ਵਿੱਚ ਅਸਮਰੱਥ। ਕਿਰਪਾ ਕਰਕੇ ਰੀਫ੍ਰੈਸ਼ ਬਟਨ ਦਬਾਓ।
        </td>
      </tr>
    `;
  }
}

function renderSupportersTable(votes, pagination) {
  if (!votes || votes.length === 0) {
    elements.supportersTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-12 text-slate-400">
          <i data-lucide="inbox" class="w-8 h-8 mx-auto mb-2 text-slate-600"></i>
          ਕੋਈ ਸਮਰਥਕ ਨਹੀਂ ਮਿਲਿਆ। ਪਹਿਲੀ ਵੋਟ ਪਾਓ! (No records found)
        </td>
      </tr>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const offset = state.pageSize === 'all' ? 0 : (pagination.page - 1) * pagination.limit;

  const html = votes.map((v, index) => {
    const serial = offset + index + 1;
    const timeAgo = formatTimeAgo(v.created_at);
    
    // Choose badge style based on vote choice
    let badgeStyle = 'bg-kesari-500/20 text-kesari-300 border-kesari-500/30';
    let badgeText = 'ਖੁਦਮੁਖਤਿਆਰ ਪੰਜਾਬ';
    if (v.vote_choice && v.vote_choice.includes('Federal')) {
      badgeStyle = 'bg-blue-500/20 text-blue-300 border-blue-500/30';
      badgeText = 'ਆਨੰਦਪੁਰ ਮਤਾ';
    } else if (v.vote_choice && v.vote_choice.includes('Prisoner')) {
      badgeStyle = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
      badgeText = 'ਬੰਦੀ ਸਿੰਘ ਰਿਹਾਈ';
    }

    return `
      <tr class="hover:bg-royal-800/40 transition-colors">
        <td class="py-3.5 px-4 sm:px-6 font-mono text-xs text-slate-500 font-semibold">
          #${serial}
        </td>
        <td class="py-3.5 px-4 sm:px-6">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-full bg-gradient-to-br from-royal-800 to-royal-950 border border-kesari-500/40 text-kesari-400 flex items-center justify-center font-bold text-xs shrink-0">
              ☬
            </div>
            <div>
              <div class="font-bold text-slate-100 font-gurmukhi">${escapeHtml(v.name)}</div>
              <div class="text-[11px] text-slate-400 font-mono flex items-center gap-1">
                <i data-lucide="shield-check" class="w-3 h-3 text-emerald-400"></i> ਪ੍ਰਮਾਣਿਤ ਵੋਟਰ (Verified)
              </div>
            </div>
          </div>
        </td>
        <td class="py-3.5 px-4 sm:px-6">
          <div class="flex items-center gap-1.5 text-slate-200 text-xs sm:text-sm">
            <i data-lucide="map-pin" class="w-3.5 h-3.5 text-kesari-400 shrink-0"></i>
            <span class="font-medium">${escapeHtml(v.city)}</span>
          </div>
        </td>
        <td class="py-3.5 px-4 sm:px-6">
          <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${badgeStyle}">
            <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
            <span>${badgeText}</span>
          </span>
        </td>
        <td class="py-3.5 px-4 sm:px-6 hidden md:table-cell max-w-xs truncate text-xs text-slate-400 italic">
          ${v.message ? `"${escapeHtml(v.message)}"` : '<span class="text-slate-600">—</span>'}
        </td>
        <td class="py-3.5 px-4 sm:px-6 text-right text-xs text-slate-400 font-medium">
          ${timeAgo}
        </td>
      </tr>
    `;
  }).join('');

  elements.supportersTableBody.innerHTML = html;
  if (window.lucide) window.lucide.createIcons();
}

function renderPaginationControls(pagination) {
  const start = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const end = Math.min(pagination.total, pagination.page * pagination.limit);

  elements.showingRange.textContent = state.pageSize === 'all' ? `1 - ${pagination.total}` : `${start} - ${end}`;
  elements.totalSupportersCount.textContent = pagination.total;

  elements.prevPageBtn.disabled = pagination.page <= 1;
  elements.nextPageBtn.disabled = pagination.page >= pagination.totalPages;

  // Build numbered pages (1, 2, 3...)
  let pageButtonsHtml = '';
  const maxButtons = 5;
  let startPage = Math.max(1, pagination.page - 2);
  let endPage = Math.min(pagination.totalPages, startPage + maxButtons - 1);

  if (endPage - startPage < maxButtons - 1) {
    startPage = Math.max(1, endPage - maxButtons + 1);
  }

  for (let i = startPage; i <= endPage; i++) {
    const isActive = i === pagination.page;
    pageButtonsHtml += `
      <button data-page="${i}" class="page-num-btn px-2.5 py-1 rounded-lg border text-xs font-bold transition-colors ${
        isActive 
          ? 'bg-kesari-500 text-royal-950 border-kesari-500' 
          : 'bg-royal-900 hover:bg-royal-800 text-slate-300 border-slate-700'
      }">
        ${i}
      </button>
    `;
  }

  elements.pageNumbersContainer.innerHTML = pageButtonsHtml;

  // Attach page jump clicks
  document.querySelectorAll('.page-num-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.currentPage = parseInt(btn.dataset.page, 10);
      loadSupporters();
    });
  });
}

// Setup Supporters Controls (Page Size selector: 10 default, search, refresh)
function setupSupportersControls() {
  // Page size selector (Default: 10, select for 25, 50, 100, all)
  elements.pageSizeSelector.addEventListener('change', (e) => {
    state.pageSize = e.target.value;
    state.currentPage = 1;
    loadSupporters();
  });

  // Search input with debounce
  let searchTimeout = null;
  elements.supporterSearch.addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      state.searchQuery = e.target.value.trim();
      state.currentPage = 1;
      loadSupporters();
    }, 350);
  });

  // Refresh button
  elements.refreshSupportersBtn.addEventListener('click', () => {
    loadSupporters();
    showToast('ਸੂਚੀ ਰੀਫ੍ਰੈਸ਼ ਕੀਤੀ ਗਈ (Refreshed)', 'success');
  });

  // Prev / Next Buttons
  elements.prevPageBtn.addEventListener('click', () => {
    if (state.currentPage > 1) {
      state.currentPage--;
      loadSupporters();
    }
  });

  elements.nextPageBtn.addEventListener('click', () => {
    if (state.currentPage < state.totalPages) {
      state.currentPage++;
      loadSupporters();
    }
  });
}

// ==========================================
// LATEST NEWS FROM 5 LEADING WEBSITES OF PUNJAB
// ==========================================
async function loadNews() {
  elements.newsCardsGrid.innerHTML = `
    <div class="col-span-full text-center py-16 text-slate-400">
      <div class="inline-block animate-spin mr-2"><i data-lucide="loader-2" class="w-6 h-6 text-kesari-400"></i></div>
      ਪੰਜਾਬ ਦੀਆਂ 5 ਪ੍ਰਮੁੱਖ ਅਖਬਾਰਾਂ ਤੋਂ ਖ਼ਬਰਾਂ ਇਕੱਤਰ ਕੀਤੀਆਂ ਜਾ ਰਹੀਆਂ ਹਨ...
    </div>
  `;
  if (window.lucide) window.lucide.createIcons();

  try {
    const res = await fetch(`/api/news?source=${state.selectedNewsSource}&limit=12`);
    const data = await res.json();
    state.newsArticles = data.articles || [];
    renderNewsCards(state.newsArticles);
  } catch (err) {
    console.error('Error fetching news:', err);
    elements.newsCardsGrid.innerHTML = `
      <div class="col-span-full text-center py-12 text-red-400">
        ਖ਼ਬਰਾਂ ਲੋਡ ਕਰਨ ਵਿੱਚ ਅਸਮਰੱਥ। ਕਿਰਪਾ ਕਰਕੇ ਰੀਫ੍ਰੈਸ਼ ਬਟਨ ਦਬਾਓ।
      </div>
    `;
  }
}

function renderNewsCards(articles) {
  if (!articles || articles.length === 0) {
    elements.newsCardsGrid.innerHTML = `
      <div class="col-span-full text-center py-12 text-slate-400">
        ਇਸ ਸਰੋਤ ਤੋਂ ਫਿਲਹਾਲ ਕੋਈ ਤਾਜ਼ਾ ਖ਼ਬਰ ਨਹੀਂ ਮਿਲੀ।
      </div>
    `;
    return;
  }

  const html = articles.map(art => {
    return `
      <article class="news-card bg-royal-900/80 border border-slate-800 rounded-3xl p-6 flex flex-col justify-between backdrop-blur-sm">
        <div class="space-y-3">
          
          <!-- Source Badge & Timestamp -->
          <div class="flex items-center justify-between text-xs">
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold border ${art.badgeColor || 'bg-slate-800 text-slate-200 border-slate-700'}">
              <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
              <span>${escapeHtml(art.source_name)}</span>
            </span>
            <span class="text-slate-400 font-medium">${escapeHtml(art.pub_date || 'Recent')}</span>
          </div>

          <!-- Headline -->
          <h3 class="font-bold text-slate-100 text-base sm:text-lg line-clamp-2 hover:text-kesari-400 transition-colors leading-snug">
            <a href="${escapeHtml(art.link)}" target="_blank" rel="noopener noreferrer">
              ${escapeHtml(art.title)}
            </a>
          </h3>

          <!-- Excerpt -->
          <p class="text-xs sm:text-sm text-slate-300 line-clamp-3 leading-relaxed">
            ${escapeHtml(art.summary || 'Click below to read full report from the leading publication.')}
          </p>

        </div>

        <!-- Card Footer with External Read Link -->
        <div class="pt-5 mt-4 border-t border-slate-800/80 flex items-center justify-between text-xs">
          <span class="text-slate-400 font-mono">${escapeHtml(art.category || 'Punjab Affairs')}</span>
          <a href="${escapeHtml(art.link)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-kesari-400 hover:text-kesari-300 font-bold group">
            <span>ਪੂਰੀ ਖ਼ਬਰ ਪੜ੍ਹੋ (Read)</span>
            <i data-lucide="external-link" class="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"></i>
          </a>
        </div>
      </article>
    `;
  }).join('');

  elements.newsCardsGrid.innerHTML = html;
  if (window.lucide) window.lucide.createIcons();
}

function setupNewsControls() {
  // Source Filter Buttons (All, Tribune, PTC, Babushahi, Spokesman, Ajit)
  document.querySelectorAll('.news-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.news-filter-btn').forEach(b => {
        b.classList.remove('active', 'bg-kesari-500', 'text-royal-950', 'shadow-md', 'font-bold');
        b.classList.add('bg-royal-900', 'text-slate-300', 'font-medium');
      });

      btn.classList.add('active', 'bg-kesari-500', 'text-royal-950', 'shadow-md', 'font-bold');
      btn.classList.remove('bg-royal-900', 'text-slate-300', 'font-medium');

      state.selectedNewsSource = btn.dataset.source;
      loadNews();
    });
  });

  // Manual Refresh Button
  elements.refreshNewsBtn.addEventListener('click', async () => {
    elements.newsRefreshIcon.classList.add('animate-spin');
    try {
      await fetch('/api/news/refresh', { method: 'POST' });
      await loadNews();
      showToast('ਪੰਜਾਬ ਦੀਆਂ 4 ਪ੍ਰਮੁੱਖ ਵੈੱਬਸਾਈਟਾਂ ਤੋਂ ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ ਰੀਫ੍ਰੈਸ਼ ਹੋ ਗਈਆਂ! (2 posts each)', 'success');
    } catch (e) {
      console.error(e);
    } finally {
      setTimeout(() => elements.newsRefreshIcon.classList.remove('animate-spin'), 600);
    }
  });
}

// ==========================================
// STATS & REAL-TIME VISITORS METRICS
// ==========================================
async function fetchStats() {
  try {
    const res = await fetch('/api/stats');
    const stats = await res.json();
    updateStatsUI(stats);
  } catch (err) {
    console.error('Error fetching stats:', err);
  }
}

function updateStatsUI(stats) {
  if (elements.heroTotalVotes) {
    elements.heroTotalVotes.textContent = `${stats.totalVotes}+`;
  }
  if (elements.heroCitiesCount) {
    const count = (stats.topCities && stats.topCities.length) ? stats.topCities.length : 12;
    elements.heroCitiesCount.textContent = `${count * 4}+`;
  }
}

// Update Real-Time Visitors UI in Footer
function updateVisitorsUI(data) {
  if (!data) return;

  if (elements.footerActiveVisitors && data.activeVisitors !== undefined) {
    elements.footerActiveVisitors.textContent = data.activeVisitors.toLocaleString();
    elements.footerActiveVisitors.classList.add('scale-110', 'text-emerald-300');
    setTimeout(() => {
      elements.footerActiveVisitors.classList.remove('scale-110', 'text-emerald-300');
    }, 600);
  }

  if (elements.footerTotalVisits && data.totalVisits !== undefined) {
    elements.footerTotalVisits.textContent = data.totalVisits.toLocaleString();
  }
}

async function fetchVisitors() {
  try {
    const res = await fetch('/api/visitors');
    if (res.ok) {
      const data = await res.json();
      updateVisitorsUI(data);
    }
  } catch (e) {
    console.warn('Could not fetch visitors data:', e);
  }
}

// Helper: Escape HTML strings to protect against XSS
function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ==========================================
// MOBILE DRAWER
// ==========================================
function setupMobileMenu() {
  if (elements.mobileMenuBtn && elements.mobileMenu) {
    elements.mobileMenuBtn.addEventListener('click', () => {
      elements.mobileMenu.classList.toggle('hidden');
    });

    document.querySelectorAll('.mobile-nav-link').forEach(link => {
      link.addEventListener('click', () => {
        elements.mobileMenu.classList.add('hidden');
      });
    });
  }
}

// ==========================================
// BLOG & ADMIN TOTAL CONTROL PANEL
// ==========================================
const blogState = {
  platform: 'all',
  search: '',
  posts: []
};

const adminState = {
  token: sessionStorage.getItem('wpd_admin_token') || '',
  posts: [],
  sources: []
};

function getPlatformMeta(platform) {
  switch ((platform || 'manual').toLowerCase()) {
    case 'youtube':
      return { label: 'YouTube', badge: 'bg-red-900/80 text-red-200 border-red-700/50', icon: 'youtube' };
    case 'facebook':
      return { label: 'Facebook', badge: 'bg-blue-900/80 text-blue-200 border-blue-700/50', icon: 'facebook' };
    case 'instagram':
      return { label: 'Instagram', badge: 'bg-pink-900/80 text-pink-200 border-pink-700/50', icon: 'instagram' };
    default:
      return { label: 'Official Blog', badge: 'bg-kesari-500/20 text-kesari-300 border-kesari-500/40', icon: 'file-text' };
  }
}

async function loadBlogPosts() {
  const grid = document.getElementById('blog-posts-grid');
  if (!grid) return;

  try {
    const params = new URLSearchParams({
      platform: blogState.platform,
      search: blogState.search,
      limit: 30
    });
    const res = await fetch(`/api/blog?${params.toString()}`);
    const data = await res.json();
    blogState.posts = data.posts || [];
    renderBlogPosts(blogState.posts);
  } catch (err) {
    console.error('Error loading blog posts:', err);
    grid.innerHTML = `<div class="col-span-full text-center py-10 text-red-400">ਬਲੌਗ ਲੋਡ ਕਰਨ ਵਿੱਚ ਅਸਮਰੱਥ।</div>`;
  }
}

function renderBlogPosts(posts) {
  const grid = document.getElementById('blog-posts-grid');
  if (!grid) return;

  if (!posts || posts.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full text-center py-12 text-slate-400 bg-royal-900/50 border border-slate-800 rounded-3xl">
        <i data-lucide="file-text" class="w-8 h-8 mx-auto mb-2 text-slate-600"></i>
        <p class="font-gurmukhi">ਇਸ ਸ਼੍ਰੇਣੀ ਵਿੱਚ ਅਜੇ ਕੋਈ ਬਲੌਗ ਪੋਸਟ ਨਹੀਂ ਹੈ। ਐਡਮਿਨ ਪੈਨਲ ਤੋਂ ਨਵੀਂ ਪੋਸਟ ਪਾਓ ਜਾਂ ਸੋਸ਼ਲ ਲਿੰਕ ਸਿੰਕ ਕਰੋ।</p>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  grid.innerHTML = posts.map(post => {
    const meta = getPlatformMeta(post.source_platform);
    const dateStr = post.published_at
      ? new Date(post.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : 'Recent';

    let mediaHtml = '';
    if (post.embed_url) {
      mediaHtml = `
        <div class="relative rounded-2xl overflow-hidden aspect-video bg-black border border-slate-800 mb-3">
          <iframe src="${escapeHtml(post.embed_url)}" title="${escapeHtml(post.title)}" class="w-full h-full" frameborder="0" allowfullscreen loading="lazy"></iframe>
        </div>
      `;
    } else if (post.media_url) {
      mediaHtml = `
        <div class="relative rounded-2xl overflow-hidden aspect-video bg-royal-950 border border-slate-800 mb-3">
          <img src="${escapeHtml(post.media_url)}" alt="${escapeHtml(post.title)}" class="w-full h-full object-cover" loading="lazy" onerror="this.parentElement.style.display='none'">
        </div>
      `;
    }

    return `
      <article class="news-card bg-royal-900/85 border border-slate-800 rounded-3xl p-6 flex flex-col justify-between backdrop-blur-sm">
        <div>
          <div class="flex items-center justify-between gap-2 text-xs mb-3">
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold border ${meta.badge}">
              <i data-lucide="${meta.icon}" class="w-3.5 h-3.5"></i>
              <span>${meta.label}</span>
            </span>
            <div class="flex items-center gap-2">
              ${post.is_pinned ? '<span class="px-2 py-0.5 rounded-full bg-kesari-500/20 text-kesari-300 border border-kesari-500/30 text-[10px] font-bold">📌 Pinned</span>' : ''}
              <span class="text-slate-400 font-medium">${dateStr}</span>
            </div>
          </div>

          ${mediaHtml}

          <h3 class="font-bold text-slate-100 text-base sm:text-lg line-clamp-2 leading-snug font-gurmukhi mb-2">
            ${escapeHtml(post.title)}
          </h3>

          <p class="text-xs sm:text-sm text-slate-300 line-clamp-3 leading-relaxed font-gurmukhi">
            ${escapeHtml(post.excerpt || post.content)}
          </p>
        </div>

        <div class="pt-4 mt-4 border-t border-slate-800/80 flex items-center justify-between text-xs">
          <span class="text-slate-400 truncate max-w-[140px]">${escapeHtml(post.category || 'Official Update')}</span>
          <div class="flex items-center gap-3">
            <button data-read-blog="${post.id}" class="read-blog-btn text-kesari-400 hover:text-kesari-300 font-bold cursor-pointer">
              ਪੂਰਾ ਪੜ੍ਹੋ (Read)
            </button>
            ${post.source_url ? `
              <a href="${escapeHtml(post.source_url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-slate-300 hover:text-white">
                <span>Link</span>
                <i data-lucide="external-link" class="w-3 h-3"></i>
              </a>
            ` : ''}
          </div>
        </div>
      </article>
    `;
  }).join('');

  document.querySelectorAll('.read-blog-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.readBlog);
      const post = blogState.posts.find(p => Number(p.id) === id);
      if (post) openBlogReaderModal(post);
    });
  });

  if (window.lucide) window.lucide.createIcons();
}

function openBlogReaderModal(post) {
  const modal = document.getElementById('blog-reader-modal');
  const container = document.getElementById('blog-reader-content');
  if (!modal || !container) return;

  const meta = getPlatformMeta(post.source_platform);
  const dateStr = post.published_at ? new Date(post.published_at).toLocaleString() : 'Recent';

  container.innerHTML = `
    <div class="flex items-center gap-2 text-xs">
      <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold border ${meta.badge}">
        <i data-lucide="${meta.icon}" class="w-3.5 h-3.5"></i> ${meta.label}
      </span>
      <span class="text-slate-400">${escapeHtml(post.category || '')} • ${dateStr}</span>
    </div>
    <h2 class="text-2xl font-extrabold text-slate-100 font-gurmukhi leading-snug">${escapeHtml(post.title)}</h2>
    <p class="text-xs text-kesari-400 font-medium">By ${escapeHtml(post.author || 'Waris Punjab De Admin')}</p>
    ${post.embed_url ? `
      <div class="rounded-2xl overflow-hidden aspect-video bg-black border border-slate-800">
        <iframe src="${escapeHtml(post.embed_url)}" class="w-full h-full" frameborder="0" allowfullscreen></iframe>
      </div>
    ` : (post.media_url ? `
      <img src="${escapeHtml(post.media_url)}" alt="${escapeHtml(post.title)}" class="w-full max-h-80 object-cover rounded-2xl border border-slate-800">
    ` : '')}
    <div class="text-sm sm:text-base text-slate-200 leading-relaxed whitespace-pre-line font-gurmukhi pt-2">
      ${escapeHtml(post.content)}
    </div>
    ${post.source_url ? `
      <div class="pt-4 border-t border-slate-800">
        <a href="${escapeHtml(post.source_url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 bg-kesari-500 text-royal-950 font-bold text-xs px-4 py-2.5 rounded-xl">
          <span>View Original Post on ${meta.label}</span>
          <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
        </a>
      </div>
    ` : ''}
  `;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (window.lucide) window.lucide.createIcons();
}

function setupBlogControls() {
  document.querySelectorAll('.blog-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.blog-filter-btn').forEach(b => {
        b.classList.remove('active', 'bg-kesari-500', 'text-royal-950', 'shadow-md', 'font-bold');
        b.classList.add('bg-royal-900', 'text-slate-300', 'font-medium');
      });
      btn.classList.add('active', 'bg-kesari-500', 'text-royal-950', 'shadow-md', 'font-bold');
      btn.classList.remove('bg-royal-900', 'text-slate-300', 'font-medium');
      blogState.platform = btn.dataset.platform;
      loadBlogPosts();
    });
  });

  const searchInput = document.getElementById('blog-search-input');
  if (searchInput) {
    let t = null;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(t);
      t = setTimeout(() => {
        blogState.search = e.target.value.trim();
        loadBlogPosts();
      }, 300);
    });
  }

  const closeReader = document.getElementById('close-reader-modal-btn');
  const readerModal = document.getElementById('blog-reader-modal');
  if (closeReader && readerModal) {
    closeReader.addEventListener('click', () => {
      readerModal.classList.add('hidden');
      readerModal.classList.remove('flex');
    });
    readerModal.addEventListener('click', (e) => {
      if (e.target === readerModal) {
        readerModal.classList.add('hidden');
        readerModal.classList.remove('flex');
      }
    });
  }
}

// Admin API Helper
async function adminFetch(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'x-admin-token': adminState.token,
    ...(options.headers || {})
  };
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    adminLogout();
    throw new Error('Session expired or invalid passcode.');
  }
  return res;
}

function openAdminModal() {
  const modal = document.getElementById('admin-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (adminState.token) {
    showAdminDashboard();
  } else {
    showAdminLogin();
  }
  if (window.lucide) window.lucide.createIcons();
}

function closeAdminModal() {
  const modal = document.getElementById('admin-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function showAdminLogin() {
  document.getElementById('admin-login-view')?.classList.remove('hidden');
  document.getElementById('admin-dashboard-view')?.classList.add('hidden');
  document.getElementById('admin-logout-btn')?.classList.add('hidden');
}

function showAdminDashboard() {
  document.getElementById('admin-login-view')?.classList.add('hidden');
  document.getElementById('admin-dashboard-view')?.classList.remove('hidden');
  document.getElementById('admin-logout-btn')?.classList.remove('hidden');
  document.getElementById('live-supporters-admin-export')?.classList.remove('hidden');
  loadAdminSocialSources();
  loadAdminBlogList();
  loadAdminSupporters();
  loadAdminNewsList();
  loadAdminAdsSettings();
}

function adminLogout() {
  adminState.token = '';
  sessionStorage.removeItem('wpd_admin_token');
  document.getElementById('live-supporters-admin-export')?.classList.add('hidden');
  showAdminLogin();
}

async function loadAdminSocialSources() {
  const container = document.getElementById('admin-social-sources-list');
  if (!container) return;
  try {
    const res = await adminFetch('/api/admin/social-sources');
    const data = await res.json();
    adminState.sources = data.sources || [];

    if (adminState.sources.length === 0) {
      container.innerHTML = `<div class="text-xs text-slate-400 p-4 rounded-xl bg-royal-950/60 border border-slate-800">ਅਜੇ ਕੋਈ Facebook, Instagram ਜਾਂ YouTube ਲਿੰਕ ਸੇਵ ਨਹੀਂ ਕੀਤਾ ਗਿਆ। ਉੱਪਰ ਫਾਰਮ ਵਿੱਚ ਲਿੰਕ ਦਰਜ ਕਰੋ।</div>`;
      return;
    }

    container.innerHTML = adminState.sources.map(src => {
      const meta = getPlatformMeta(src.platform);
      return `
        <div class="bg-royal-950/80 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${meta.badge}">
                <i data-lucide="${meta.icon}" class="w-3 h-3"></i> ${meta.label}
              </span>
              <span class="font-bold text-sm text-slate-100">${escapeHtml(src.label)}</span>
              <span class="text-[10px] px-2 py-0.5 rounded-full ${src.is_active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'}">
                ${src.is_active ? 'Active' : 'Paused'}
              </span>
            </div>
            <div class="text-xs text-slate-400 truncate">${escapeHtml(src.source_url)}</div>
            <div class="text-[11px] text-kesari-400">${escapeHtml(src.last_status || 'Ready')}</div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button data-toggle-source="${src.id}" data-active="${src.is_active ? '1' : '0'}" class="px-3 py-1.5 rounded-lg text-xs bg-royal-800 hover:bg-royal-700 text-slate-200 border border-slate-700 cursor-pointer">
              ${src.is_active ? 'Pause' : 'Activate'}
            </button>
            <button data-delete-source="${src.id}" class="px-3 py-1.5 rounded-lg text-xs bg-red-950/80 hover:bg-red-900 text-red-200 border border-red-800/50 cursor-pointer">
              Delete
            </button>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-toggle-source]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.toggleSource;
        const currentlyActive = btn.dataset.active === '1';
        await adminFetch(`/api/admin/social-sources/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ is_active: !currentlyActive })
        });
        loadAdminSocialSources();
      });
    });

    container.querySelectorAll('[data-delete-source]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('ਕੀ ਤੁਸੀਂ ਇਹ ਸੋਸ਼ਲ ਲਿੰਕ ਹਟਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ?')) return;
        await adminFetch(`/api/admin/social-sources/${btn.dataset.deleteSource}`, { method: 'DELETE' });
        loadAdminSocialSources();
        showToast('Social feed source deleted.', 'success');
      });
    });

    if (window.lucide) window.lucide.createIcons();
  } catch (err) {
    console.error(err);
  }
}

async function loadAdminBlogList() {
  const container = document.getElementById('admin-blog-list');
  if (!container) return;
  try {
    const res = await adminFetch('/api/admin/blog');
    const data = await res.json();
    adminState.posts = data.posts || [];

    if (adminState.posts.length === 0) {
      container.innerHTML = `<div class="text-xs text-slate-400 p-4">No blog posts yet.</div>`;
      return;
    }

    container.innerHTML = adminState.posts.map(p => {
      const meta = getPlatformMeta(p.source_platform);
      return `
        <div class="bg-royal-950/80 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="space-y-1 min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badge}">${meta.label}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${p.status === 'published' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">
                ${p.status === 'published' ? 'Published' : 'Draft'}
              </span>
              ${p.is_pinned ? '<span class="text-[10px] text-kesari-400 font-bold">📌 Pinned</span>' : ''}
            </div>
            <div class="font-bold text-sm text-slate-100 truncate font-gurmukhi">${escapeHtml(p.title)}</div>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button data-edit-post="${p.id}" class="px-2.5 py-1.5 rounded-lg text-xs bg-royal-800 hover:bg-royal-700 text-slate-200 border border-slate-700 cursor-pointer">Edit</button>
            <button data-toggle-status="${p.id}" data-status="${p.status}" class="px-2.5 py-1.5 rounded-lg text-xs bg-royal-800 hover:bg-royal-700 text-kesari-300 border border-slate-700 cursor-pointer">
              ${p.status === 'published' ? 'Unpublish' : 'Publish'}
            </button>
            <button data-toggle-pin="${p.id}" data-pinned="${p.is_pinned ? '1' : '0'}" class="px-2.5 py-1.5 rounded-lg text-xs bg-royal-800 hover:bg-royal-700 text-amber-300 border border-slate-700 cursor-pointer">
              ${p.is_pinned ? 'Unpin' : 'Pin'}
            </button>
            <button data-delete-post="${p.id}" class="px-2.5 py-1.5 rounded-lg text-xs bg-red-950/80 hover:bg-red-900 text-red-200 border border-red-800/50 cursor-pointer">Delete</button>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-edit-post]').forEach(btn => {
      btn.addEventListener('click', () => {
        const post = adminState.posts.find(x => Number(x.id) === Number(btn.dataset.editPost));
        if (!post) return;
        document.getElementById('blog-edit-id').value = post.id;
        document.getElementById('blog-title-input').value = post.title || '';
        document.getElementById('blog-category-input').value = post.category || 'Official Update';
        document.getElementById('blog-media-input').value = post.media_url || '';
        document.getElementById('blog-source-url-input').value = post.source_url || '';
        document.getElementById('blog-content-input').value = post.content || '';
        document.getElementById('blog-status-select').value = post.status || 'published';
        document.getElementById('blog-pinned-checkbox').checked = Boolean(post.is_pinned);
        document.getElementById('blog-editor-heading').textContent = 'ਬਲੌਗ ਪੋਸਟ ਐਡਿਟ ਕਰੋ (Edit Post)';
        document.getElementById('save-blog-post-btn').textContent = 'ਅੱਪਡੇਟ ਕਰੋ / Update Post';
        document.getElementById('reset-blog-editor-btn').classList.remove('hidden');
        switchAdminTab('editor');
      });
    });

    container.querySelectorAll('[data-toggle-status]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const nextStatus = btn.dataset.status === 'published' ? 'draft' : 'published';
        await adminFetch(`/api/admin/blog/${btn.dataset.toggleStatus}`, {
          method: 'PUT',
          body: JSON.stringify({ status: nextStatus })
        });
        loadAdminBlogList();
        loadBlogPosts();
      });
    });

    container.querySelectorAll('[data-toggle-pin]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const nextPin = btn.dataset.pinned !== '1';
        await adminFetch(`/api/admin/blog/${btn.dataset.togglePin}`, {
          method: 'PUT',
          body: JSON.stringify({ is_pinned: nextPin })
        });
        loadAdminBlogList();
        loadBlogPosts();
      });
    });

    container.querySelectorAll('[data-delete-post]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('ਕੀ ਤੁਸੀਂ ਇਹ ਬਲੌਗ ਪੋਸਟ ਹਟਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ?')) return;
        await adminFetch(`/api/admin/blog/${btn.dataset.deletePost}`, { method: 'DELETE' });
        loadAdminBlogList();
        loadBlogPosts();
        showToast('Blog post deleted.', 'success');
      });
    });
  } catch (err) {
    console.error(err);
  }
}

function switchAdminTab(tabName) {
  document.querySelectorAll('.admin-tab-btn').forEach(b => {
    const active = b.dataset.adminTab === tabName;
    b.classList.toggle('active', active);
    b.classList.toggle('bg-kesari-500', active);
    b.classList.toggle('text-royal-950', active);
    b.classList.toggle('font-bold', active);
    b.classList.toggle('bg-royal-800', !active);
    b.classList.toggle('text-slate-300', !active);
    b.classList.toggle('font-medium', !active);
  });
  document.querySelectorAll('.admin-tab-panel').forEach(p => {
    p.classList.toggle('hidden', p.id !== `admin-tab-${tabName}`);
  });
}

function resetBlogEditor() {
  document.getElementById('manual-blog-form')?.reset();
  document.getElementById('blog-edit-id').value = '';
  document.getElementById('blog-editor-heading').textContent = 'ਨਵੀਂ ਬਲੌਗ ਪੋਸਟ ਲਿਖੋ (Write Manual Post)';
  document.getElementById('save-blog-post-btn').textContent = 'ਪ੍ਰਕਾਸ਼ਿਤ ਕਰੋ / Publish Post';
  document.getElementById('reset-blog-editor-btn')?.classList.add('hidden');
}

function setupAdminPanel() {
  document.getElementById('footer-open-admin-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    openAdminModal();
  });

  document.getElementById('close-admin-modal-btn')?.addEventListener('click', closeAdminModal);
  document.getElementById('admin-logout-btn')?.addEventListener('click', adminLogout);

  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchAdminTab(btn.dataset.adminTab));
  });

  // Login Form
  document.getElementById('admin-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const passcode = document.getElementById('admin-passcode-input').value.trim();
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode })
      });
      if (res.ok) {
        adminState.token = passcode;
        sessionStorage.setItem('wpd_admin_token', passcode);
        document.getElementById('admin-passcode-input').value = '';
        showAdminDashboard();
        showToast('Admin Panel Unlocked!', 'success');
      } else {
        showToast('ਗਲਤ ਪਾਸਕੋਡ (Invalid Admin Passcode)', 'error');
      }
    } catch (err) {
      showToast('Login failed.', 'error');
    }
  });

  // Save Social Source Form
  document.getElementById('social-source-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const platform = document.getElementById('social-platform-select').value;
    const label = document.getElementById('social-label-input').value.trim();
    const source_url = document.getElementById('social-url-input').value.trim();

    try {
      const res = await adminFetch('/api/admin/social-sources', {
        method: 'POST',
        body: JSON.stringify({ platform, label, source_url, auto_publish: true, is_active: true })
      });
      const data = await res.json();
      if (res.ok) {
        document.getElementById('social-source-form').reset();
        await loadAdminSocialSources();
        await loadBlogPosts();
        await loadAdminBlogList();
        showToast(data.syncResult?.status || 'Social link saved & synced!', 'success');
      } else {
        showToast(data.error || 'Could not save social link.', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Sync All Social Sources Button
  document.getElementById('sync-all-social-btn')?.addEventListener('click', async () => {
    const icon = document.getElementById('sync-all-icon');
    icon?.classList.add('animate-spin');
    try {
      const res = await adminFetch('/api/admin/social-sources/sync', { method: 'POST' });
      const data = await res.json();
      await loadAdminSocialSources();
      await loadBlogPosts();
      await loadAdminBlogList();
      showToast(`Synced ${data.totalSources} source(s), ${data.totalAdded} new post(s) published!`, 'success');
    } catch (err) {
      showToast('Sync failed.', 'error');
    } finally {
      setTimeout(() => icon?.classList.remove('animate-spin'), 500);
    }
  });

  // Manual Blog Form (Create / Edit)
  document.getElementById('manual-blog-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('blog-edit-id').value;
    const payload = {
      title: document.getElementById('blog-title-input').value.trim(),
      category: document.getElementById('blog-category-input').value.trim() || 'Official Update',
      media_url: document.getElementById('blog-media-input').value.trim(),
      source_url: document.getElementById('blog-source-url-input').value.trim(),
      content: document.getElementById('blog-content-input').value.trim(),
      status: document.getElementById('blog-status-select').value,
      is_pinned: document.getElementById('blog-pinned-checkbox').checked
    };

    try {
      const url = editId ? `/api/admin/blog/${editId}` : '/api/admin/blog';
      const method = editId ? 'PUT' : 'POST';
      const res = await adminFetch(url, { method, body: JSON.stringify(payload) });
      const data = await res.json();
      if (res.ok) {
        resetBlogEditor();
        await loadBlogPosts();
        await loadAdminBlogList();
        switchAdminTab('manage');
        showToast(editId ? 'Blog post updated!' : 'Blog post published!', 'success');
      } else {
        showToast(data.error || 'Failed to save blog post.', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('reset-blog-editor-btn')?.addEventListener('click', resetBlogEditor);
  document.getElementById('admin-refresh-posts-btn')?.addEventListener('click', loadAdminBlogList);

  // Admin Export Excel & PDF Buttons (Includes Phone & Status for Admin)
  document.getElementById('admin-export-excel-btn')?.addEventListener('click', () => {
    exportSupportersToExcel(adminState.supporters || [], {
      includePhone: true,
      filename: 'waris-punjab-de-admin-supporters'
    });
  });
  document.getElementById('admin-export-pdf-btn')?.addEventListener('click', () => {
    exportSupportersToPdf(adminState.supporters || [], {
      includePhone: true,
      title: 'Waris Punjab De — Admin Registered Supporters List'
    });
  });

  // Public Export Excel & PDF Buttons (Strictly NO Phone Numbers)
  document.getElementById('export-public-excel-btn')?.addEventListener('click', async () => {
    try {
      const q = new URLSearchParams({ page: 1, limit: 'all', search: state.searchQuery });
      const res = await fetch(`/api/votes?${q.toString()}`);
      const data = await res.json();
      exportSupportersToExcel(data.votes || [], {
        includePhone: false,
        filename: 'waris-punjab-de-supporters'
      });
    } catch (err) {
      showToast('Failed to export Excel.', 'error');
    }
  });
  document.getElementById('export-public-pdf-btn')?.addEventListener('click', async () => {
    try {
      const q = new URLSearchParams({ page: 1, limit: 'all', search: state.searchQuery });
      const res = await fetch(`/api/votes?${q.toString()}`);
      const data = await res.json();
      exportSupportersToPdf(data.votes || [], {
        includePhone: false,
        title: 'ਵਾਰਿਸ ਪੰਜਾਬ ਦੇ — ਸਮਰਥਕਾਂ ਅਤੇ ਵੋਟਰਾਂ ਦੀ ਸੂਚੀ (Supporters List)'
      });
    } catch (err) {
      showToast('Failed to export PDF.', 'error');
    }
  });

  // Supporters Management Listeners
  const supSearch = document.getElementById('admin-sup-search');
  if (supSearch) {
    let t = null;
    supSearch.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(loadAdminSupporters, 300);
    });
  }
  document.getElementById('admin-sup-status-filter')?.addEventListener('change', loadAdminSupporters);
  document.getElementById('admin-refresh-supporters-btn')?.addEventListener('click', loadAdminSupporters);
  document.getElementById('admin-sup-edit-cancel')?.addEventListener('click', () => {
    document.getElementById('admin-supporter-edit-form')?.classList.add('hidden');
  });

  document.getElementById('admin-supporter-edit-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('admin-sup-edit-id').value;
    if (!id) return;

    const payload = {
      name: document.getElementById('admin-sup-name').value.trim(),
      phone: document.getElementById('admin-sup-phone').value.trim(),
      city: document.getElementById('admin-sup-city').value.trim(),
      vote_choice: document.getElementById('admin-sup-choice').value,
      message: document.getElementById('admin-sup-message').value.trim()
    };

    try {
      const res = await adminFetch(`/api/admin/supporters/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        document.getElementById('admin-supporter-edit-form')?.classList.add('hidden');
        await loadAdminSupporters();
        await loadSupporters({ silent: true });
        fetchStats();
        showToast('Supporter record updated!', 'success');
      } else {
        showToast('Failed to update supporter.', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Admin Manual News Link Form & Refresh
  document.getElementById('admin-news-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      source_code: document.getElementById('admin-news-source').value,
      link: document.getElementById('admin-news-link').value.trim(),
      category: document.getElementById('admin-news-category').value.trim() || 'Breaking News',
      title: document.getElementById('admin-news-title').value.trim(),
      summary: document.getElementById('admin-news-summary').value.trim()
    };

    try {
      const res = await adminFetch('/api/admin/news', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        document.getElementById('admin-news-form').reset();
        await loadAdminNewsList();
        await loadNews();
        showToast('News link added! (Top 2 per outlet shown live)', 'success');
      } else {
        showToast(data.error || 'Failed to add news link.', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('admin-refresh-news-btn')?.addEventListener('click', loadAdminNewsList);
}

async function loadAdminNewsList() {
  const container = document.getElementById('admin-news-list');
  if (!container) return;

  try {
    const res = await adminFetch('/api/admin/news');
    const data = await res.json();
    const articles = data.articles || [];

    if (articles.length === 0) {
      container.innerHTML = `<div class="text-xs text-slate-400 p-4 rounded-xl bg-royal-950/60 border border-slate-800">No news links yet. Add one above.</div>`;
      return;
    }

    container.innerHTML = articles.map(art => `
      <div class="bg-royal-950/80 border border-slate-800 rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="space-y-1 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${art.badgeColor || 'bg-slate-800 text-slate-200 border-slate-700'}">
              ${escapeHtml(art.source_name)}
            </span>
            <span class="text-[11px] text-slate-400">${escapeHtml(art.pub_date || '')}</span>
          </div>
          <div class="font-bold text-sm text-slate-100 truncate font-gurmukhi">${escapeHtml(art.title)}</div>
          <a href="${escapeHtml(art.link)}" target="_blank" rel="noopener noreferrer" class="text-[11px] text-kesari-400 hover:underline truncate block">
            ${escapeHtml(art.link)}
          </a>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button data-delete-news="${art.id}" class="px-3 py-1.5 rounded-lg text-xs bg-red-950/80 hover:bg-red-900 text-red-200 border border-red-800/50 cursor-pointer">
            Delete
          </button>
        </div>
      </div>
    `).join('');

    container.querySelectorAll('[data-delete-news]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('ਕੀ ਤੁਸੀਂ ਇਹ ਖ਼ਬਰ ਹਟਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ? (Delete news link?)')) return;
        await adminFetch(`/api/admin/news/${btn.dataset.deleteNews}`, { method: 'DELETE' });
        await loadAdminNewsList();
        await loadNews();
        showToast('News link deleted.', 'success');
      });
    });
  } catch (err) {
    console.error('Error loading admin news:', err);
  }
}

async function loadAdminSupporters() {
  const container = document.getElementById('admin-supporters-list');
  const countEl = document.getElementById('admin-sup-count');
  if (!container) return;

  const search = document.getElementById('admin-sup-search')?.value.trim() || '';
  const status = document.getElementById('admin-sup-status-filter')?.value || 'all';

  try {
    const params = new URLSearchParams({ search, status, limit: 200 });
    const res = await adminFetch(`/api/admin/supporters?${params.toString()}`);
    const data = await res.json();
    const list = data.supporters || [];
    adminState.supporters = list;
    if (countEl) countEl.textContent = list.length;

    if (list.length === 0) {
      container.innerHTML = `<div class="text-xs text-slate-400 p-4 rounded-xl bg-royal-950/60 border border-slate-800">No supporters found.</div>`;
      return;
    }

    container.innerHTML = list.map(s => {
      const isBlocked = Boolean(s.is_blocked);
      return `
        <div class="bg-royal-950/80 border ${isBlocked ? 'border-red-800/60 opacity-80' : 'border-slate-800'} rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="space-y-1 min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-bold text-sm text-slate-100 font-gurmukhi">${escapeHtml(s.name)}</span>
              <span class="text-[11px] text-kesari-400 font-mono">${escapeHtml(s.phone || '—')}</span>
              <span class="text-[11px] text-slate-300">• ${escapeHtml(s.city)}</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isBlocked ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'}">
                ${isBlocked ? 'Blocked' : 'Active'}
              </span>
            </div>
            <div class="text-[11px] text-slate-400 truncate">
              ${escapeHtml(s.vote_choice || '')} ${s.message ? `— "${escapeHtml(s.message)}"` : ''}
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button data-edit-sup="${s.id}" class="px-2.5 py-1.5 rounded-lg text-xs bg-royal-800 hover:bg-royal-700 text-slate-200 border border-slate-700 cursor-pointer">Edit</button>
            <button data-block-sup="${s.id}" data-blocked="${isBlocked ? '1' : '0'}" class="px-2.5 py-1.5 rounded-lg text-xs ${isBlocked ? 'bg-emerald-950/80 hover:bg-emerald-900 text-emerald-200 border-emerald-700/50' : 'bg-amber-950/80 hover:bg-amber-900 text-amber-200 border-amber-700/50'} border cursor-pointer">
              ${isBlocked ? 'Unblock' : 'Block'}
            </button>
            <button data-delete-sup="${s.id}" class="px-2.5 py-1.5 rounded-lg text-xs bg-red-950/80 hover:bg-red-900 text-red-200 border border-red-800/50 cursor-pointer">Delete</button>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-edit-sup]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sup = list.find(x => Number(x.id) === Number(btn.dataset.editSup));
        if (!sup) return;
        document.getElementById('admin-sup-edit-id').value = sup.id;
        document.getElementById('admin-sup-name').value = sup.name || '';
        document.getElementById('admin-sup-phone').value = sup.phone || '';
        document.getElementById('admin-sup-city').value = sup.city || '';
        document.getElementById('admin-sup-choice').value = sup.vote_choice || 'Yes - Independent Punjab';
        document.getElementById('admin-sup-message').value = sup.message || '';
        document.getElementById('admin-supporter-edit-form')?.classList.remove('hidden');
      });
    });

    container.querySelectorAll('[data-block-sup]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const nextBlocked = btn.dataset.blocked !== '1';
        await adminFetch(`/api/admin/supporters/${btn.dataset.blockSup}`, {
          method: 'PUT',
          body: JSON.stringify({ is_blocked: nextBlocked })
        });
        await loadAdminSupporters();
        await loadSupporters({ silent: true });
        fetchStats();
        showToast(nextBlocked ? 'Supporter blocked & hidden from public list.' : 'Supporter unblocked!', 'success');
      });
    });

    container.querySelectorAll('[data-delete-sup]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('ਕੀ ਤੁਸੀਂ ਇਸ ਸਮਰਥਕ ਨੂੰ ਹਮੇਸ਼ਾ ਲਈ ਹਟਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ? (Delete permanently?)')) return;
        await adminFetch(`/api/admin/supporters/${btn.dataset.deleteSup}`, { method: 'DELETE' });
        await loadAdminSupporters();
        await loadSupporters({ silent: true });
        fetchStats();
        showToast('Supporter deleted.', 'success');
      });
    });
  } catch (err) {
    console.error('Error loading admin supporters:', err);
  }
}

// ==========================================
// EXPORT SUPPORTERS LIST (EXCEL & PDF)
// ==========================================
function formatSupporterRows(list, includePhone = false) {
  return list.map((s, idx) => {
    const row = {
      'Sr No.': idx + 1,
      'Name': s.name || '',
      'City': s.city || '',
      'State / Country': s.state_or_country || 'Punjab, India',
      'Vote Choice': s.vote_choice || '',
      'Message': s.message || '',
      'Registered At': s.created_at ? new Date(s.created_at).toLocaleString() : ''
    };
    if (includePhone) {
      row['Phone'] = s.phone || '';
      row['Status'] = s.is_blocked ? 'Blocked' : 'Active';
    }
    return row;
  });
}

function exportSupportersToExcel(list, { includePhone = false, filename = 'supporters-list' } = {}) {
  if (!list || list.length === 0) {
    showToast('No records available to export.', 'error');
    return;
  }

  const rows = formatSupporterRows(list, includePhone);

  if (window.XLSX) {
    const ws = window.XLSX.utils.json_to_sheet(rows);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'Supporters');
    window.XLSX.writeFile(wb, `${filename}.xlsx`);
    showToast(`Exported ${rows.length} supporters to ${filename}.xlsx`, 'success');
    return;
  }

  // UTF-8 BOM CSV fallback if SheetJS CDN is unavailable
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Exported ${rows.length} supporters to ${filename}.csv`, 'success');
}

function exportSupportersToPdf(list, { includePhone = false, title = 'Waris Punjab De — Supporters List' } = {}) {
  if (!list || list.length === 0) {
    showToast('No records available to export.', 'error');
    return;
  }

  const win = window.open('', '_blank', 'width=1024,height=768');
  if (!win) {
    showToast('Please allow popups to export PDF.', 'error');
    return;
  }

  const rowsHtml = list.map((s, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td><strong>${escapeHtml(s.name)}</strong></td>
      ${includePhone ? `<td style="font-family:monospace;">${escapeHtml(s.phone || '—')}</td>` : ''}
      <td>${escapeHtml(s.city)}</td>
      <td>${escapeHtml(s.vote_choice || '')}</td>
      <td>${escapeHtml(s.message || '—')}</td>
      ${includePhone ? `<td>${s.is_blocked ? 'Blocked' : 'Active'}</td>` : ''}
      <td>${s.created_at ? new Date(s.created_at).toLocaleDateString() : ''}</td>
    </tr>
  `).join('');

  win.document.write(`
    <!DOCTYPE html>
    <html lang="pa">
    <head>
      <meta charset="UTF-8">
      <title>${escapeHtml(title)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Noto+Sans+Gurmukhi:wght@400;600;700&display=swap" rel="stylesheet">
      <style>
        body { font-family: 'Inter', 'Noto Sans Gurmukhi', sans-serif; color: #0f172a; padding: 24px; margin: 0; }
        .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #d97706; padding-bottom: 12px; margin-bottom: 18px; }
        .header h1 { font-size: 18px; margin: 0; color: #0a1428; }
        .meta { font-size: 12px; color: #475569; text-align: right; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
        th { background: #0a1428; color: #fbbf24; font-weight: 700; }
        tr:nth-child(even) { background: #f8fafc; }
        @media print {
          body { padding: 10px; }
          @page { size: landscape; margin: 12mm; }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>☬ ${escapeHtml(title)}</h1>
          <div style="font-size:12px;color:#64748b;margin-top:4px;">Waris Punjab De • Sardar Amritpal Singh Khalsa</div>
        </div>
        <div class="meta">
          <div>Total Records: <strong>${list.length}</strong></div>
          <div>Generated: ${new Date().toLocaleString()}</div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Name</th>
            ${includePhone ? '<th>Phone</th>' : ''}
            <th>City</th>
            <th>Vote Choice</th>
            <th>Message</th>
            ${includePhone ? '<th>Status</th>' : ''}
            <th>Date</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <script>
        window.onload = function() {
          setTimeout(function() { window.print(); }, 400);
        };
      </script>
    </body>
    </html>
  `);
  win.document.close();
}

// ==========================================
// INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  if (window.lucide) window.lucide.createIcons();

  setupMobileMenu();
  setupVoteForm();
  setupSupportersControls();
  setupNewsControls();
  setupBlogControls();
  setupAdminPanel();

  // Load initial data
  loadSupporters();
  loadNews();
  loadBlogPosts();
  loadPublicAds();
  fetchStats();
  fetchVisitors();

  // Initialize Real-time WebSocket + Polling
  initRealtime();

  // Show live-list Excel/PDF export buttons only if Admin session is active
  if (adminState.token) {
    document.getElementById('live-supporters-admin-export')?.classList.remove('hidden');
  }

  // Register WebMCP tools for in-browser AI agents
  registerWebMcpTools();
});

function registerWebMcpTools() {
  if (typeof navigator === 'undefined' || !navigator.modelContext || typeof navigator.modelContext.registerTool !== 'function') {
    return;
  }

  try {
    navigator.modelContext.registerTool({
      name: 'get_supporters_stats',
      description: 'Get live total vote count, stance breakdown, and top participating cities for Akali Dal Waris Punjab De.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => {
        const res = await fetch('/api/stats');
        return await res.json();
      }
    });

    navigator.modelContext.registerTool({
      name: 'search_supporters',
      description: 'Search the public supporters registry by name or city (phone numbers are never exposed).',
      inputSchema: {
        type: 'object',
        properties: {
          search: { type: 'string', description: 'Optional name or city filter' },
          limit: { type: 'number', description: 'Number of records to return (default 10)' }
        }
      },
      execute: async ({ search = '', limit = 10 } = {}) => {
        const q = new URLSearchParams({ page: 1, limit, search });
        const res = await fetch(`/api/votes?${q.toString()}`);
        return await res.json();
      }
    });

    navigator.modelContext.registerTool({
      name: 'get_latest_news_and_blog',
      description: 'Get the latest Punjab news (2 posts each from The Tribune, PTC News, Babushahi News, Rozana Spokesman) and official blog posts.',
      inputSchema: {
        type: 'object',
        properties: {
          source: { type: 'string', enum: ['all', 'tribune', 'ptc', 'babushahi', 'spokesman'] }
        }
      },
      execute: async ({ source = 'all' } = {}) => {
        const [newsRes, blogRes] = await Promise.all([
          fetch(`/api/news?source=${encodeURIComponent(source)}`),
          fetch('/api/blog?limit=10')
        ]);
        return {
          news: await newsRes.json(),
          blog: await blogRes.json()
        };
      }
    });
  } catch (err) {
    console.warn('WebMCP registration notice:', err);
  }
}

// ==========================================
// GOOGLE ADSENSE / ADMOB & BANNER ADS
// ==========================================
async function loadPublicAds() {
  const container = document.getElementById('public-ad-banner');
  if (!container) return;

  try {
    const res = await fetch('/api/ads/public');
    const ads = await res.json();

    if (ads.custom_banner && ads.custom_banner.enabled && ads.custom_banner.image_url) {
      container.innerHTML = `
        <div class="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Sponsored Advertisement</div>
        <a href="${escapeHtml(ads.custom_banner.target_url || '#')}" target="_blank" rel="noopener noreferrer" class="block max-w-3xl mx-auto rounded-xl overflow-hidden border border-slate-700/60 hover:border-kesari-500/40 transition-all">
          <img src="${escapeHtml(ads.custom_banner.image_url)}" alt="${escapeHtml(ads.custom_banner.title || 'Advertisement')}" class="w-full max-h-40 object-cover">
        </a>
      `;
      container.classList.remove('hidden');
      return;
    }

    if (ads.ads_enabled && ads.publisher_id && ads.slots?.top_slot_id) {
      container.innerHTML = `
        <div class="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Advertisement</div>
        <ins class="adsbygoogle"
             style="display:block"
             data-ad-client="${escapeHtml(ads.publisher_id)}"
             data-ad-slot="${escapeHtml(ads.slots.top_slot_id)}"
             data-ad-format="auto"
             data-full-width-responsive="true"></ins>
      `;
      container.classList.remove('hidden');
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch (e) {}
      return;
    }

    container.classList.add('hidden');
  } catch (err) {
    // silent fail
  }
}

async function loadAdminAdsSettings() {
  const form = document.getElementById('admin-ads-form');
  if (!form) return;

  try {
    const res = await adminFetch('/api/admin/ads');
    const data = await res.json();
    const s = data.settings || {};

    document.getElementById('admin-ads-enabled').checked = Boolean(s.ads_enabled);
    document.getElementById('admin-ads-publisher-id').value = s.publisher_id || '';
    document.getElementById('admin-ads-admob-app-id').value = s.admob_app_id || '';
    document.getElementById('admin-ads-admob-link').value = s.admob_link || 'https://admob.google.com';
    document.getElementById('admin-ads-adsense-link').value = s.adsense_approval_link || 'https://www.google.com/adsense';
    document.getElementById('admin-ads-verification').value = s.google_site_verification || '';
    document.getElementById('admin-ads-top-slot').value = s.slots?.top_slot_id || '';
    document.getElementById('admin-ads-txt-custom').value = s.ads_txt_custom || '';
    document.getElementById('admin-custom-banner-enabled').checked = Boolean(s.custom_banner?.enabled);
    document.getElementById('admin-custom-banner-title').value = s.custom_banner?.title || '';
    document.getElementById('admin-custom-banner-image').value = s.custom_banner?.image_url || '';
    document.getElementById('admin-custom-banner-url').value = s.custom_banner?.target_url || '';

    const admobBtn = document.getElementById('admin-admob-console-link');
    if (admobBtn && s.admob_link) admobBtn.href = s.admob_link;
    const adsenseBtn = document.getElementById('admin-adsense-approval-link');
    if (adsenseBtn && s.adsense_approval_link) adsenseBtn.href = s.adsense_approval_link;
  } catch (err) {
    console.error('Failed to load admin ads settings:', err);
  }
}

document.getElementById('admin-ads-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    ads_enabled: document.getElementById('admin-ads-enabled').checked,
    publisher_id: document.getElementById('admin-ads-publisher-id').value.trim(),
    admob_app_id: document.getElementById('admin-ads-admob-app-id').value.trim(),
    admob_link: document.getElementById('admin-ads-admob-link').value.trim() || 'https://admob.google.com',
    adsense_approval_link: document.getElementById('admin-ads-adsense-link').value.trim() || 'https://www.google.com/adsense',
    google_site_verification: document.getElementById('admin-ads-verification').value.trim(),
    ads_txt_custom: document.getElementById('admin-ads-txt-custom').value.trim(),
    slots: {
      top_slot_id: document.getElementById('admin-ads-top-slot').value.trim()
    },
    custom_banner: {
      enabled: document.getElementById('admin-custom-banner-enabled').checked,
      title: document.getElementById('admin-custom-banner-title').value.trim(),
      image_url: document.getElementById('admin-custom-banner-image').value.trim(),
      target_url: document.getElementById('admin-custom-banner-url').value.trim()
    }
  };

  try {
    const res = await adminFetch('/api/admin/ads', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      await loadAdminAdsSettings();
      await loadPublicAds();
      showToast('AdSense, AdMob & Meta settings saved!', 'success');
    } else {
      showToast('Failed to save ad settings.', 'error');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
});
