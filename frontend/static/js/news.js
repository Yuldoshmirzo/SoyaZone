// news.js — Banking News page

let allNews = [];
let currentCategory = 'all';

(async function() {
  const user = await requireAuth();
  if (!user) return;
  setupSidebar(user);
  const dateEl = document.getElementById('topbar-date');
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString('en-GB', {weekday:'long',day:'numeric',month:'long',year:'numeric'});
  initARIA(user);
  loadNews();
})();

async function loadNews() {
  const grid = document.getElementById('news-grid');
  if (grid) grid.innerHTML = '<div class="loading-dots"><span></span><span></span><span></span></div>';

  const res = await apiFetch('/api/news/?limit=50');
  if (!res || !res.ok) {
    if (grid) grid.innerHTML = '<div class="news-empty">Failed to load news. Try refreshing!</div>';
    return;
  }
  allNews = await res.json();

  if (allNews.length === 0) {
    // Auto-refresh once
    await refreshNews(true);
    return;
  }

  buildCategoryFilters();
  renderNews();
}

function buildCategoryFilters() {
  const cats = [...new Set(allNews.map(a=>a.category).filter(Boolean))];
  const container = document.getElementById('news-filters');
  if (!container) return;

  container.innerHTML = `<button class="filter-btn ${currentCategory==='all'?'active':''}" onclick="filterNews('all',this)">All (${allNews.length})</button>
    ${cats.map(c=>`<button class="filter-btn ${currentCategory===c?'active':''}" onclick="filterNews('${escapeHtml(c)}',this)">${escapeHtml(c)}</button>`).join('')}`;
}

function filterNews(cat, btn) {
  currentCategory = cat;
  document.querySelectorAll('.news-filters .filter-btn').forEach(b=>b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderNews();
}

function renderNews() {
  const grid = document.getElementById('news-grid');
  if (!grid) return;

  let articles = allNews;
  if (currentCategory !== 'all') articles = articles.filter(a=>a.category===currentCategory);

  if (articles.length === 0) {
    grid.innerHTML = '<div class="news-empty"><div style="font-size:3rem;margin-bottom:1rem">📰</div><p>No articles in this category yet.</p></div>';
    return;
  }

  grid.innerHTML = articles.map(a => {
    const pubDate = a.published_at ? timeAgo(a.published_at) : '';
    const summary = a.summary ? a.summary.replace(/<[^>]*>/g,'').substring(0,180) + '…' : '';
    return `<a class="news-card" href="${escapeHtml(a.url||'#')}" target="_blank" rel="noopener noreferrer">
      <div class="news-card-meta">
        <span class="news-badge">${escapeHtml(a.category||'News')}</span>
        <span class="news-date">${pubDate}</span>
      </div>
      <div class="news-card-title">${escapeHtml(a.title)}</div>
      ${summary ? `<div class="news-card-summary">${escapeHtml(summary)}</div>` : ''}
      <div class="news-card-source">📡 ${escapeHtml(a.source||'Unknown')}</div>
    </a>`;
  }).join('');
}

async function refreshNews(silent = false) {
  const btn = document.getElementById('refresh-btn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Refreshing…'; }

  const res = await apiFetch('/api/news/refresh', { method:'POST' });
  if (!silent) showBubble('Fetching latest news… 📰');

  // Wait a moment then reload
  setTimeout(async () => {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 Refresh'; }
    const res2 = await apiFetch('/api/news/?limit=50');
    if (res2 && res2.ok) {
      allNews = await res2.json();
      buildCategoryFilters();
      renderNews();
      if (!silent) showBubble(`Loaded ${allNews.length} articles! 🗞️`);
    }
  }, 3000);
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
