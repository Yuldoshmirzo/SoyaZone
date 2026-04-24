// dashboard.js — Dashboard page

(async function() {
  const user = await requireAuth();
  if (!user) return;
  setupSidebar(user);
  setupTopbar(user);
  initARIA(user);

  // Load everything in parallel
  await Promise.all([loadAssessment(user), loadTasks(), loadNews()]);
})();

async function loadAssessment(user) {
  const res = await apiFetch('/api/assessment/latest');
  if (!res || !res.ok) return;
  const data = await res.json();

  const scoreEl = document.getElementById('stat-score');

  if (!data) {
    if (scoreEl) scoreEl.textContent = 'None';
    // Show assessment prompt bubble
    setTimeout(() => showBubble("Take the 2-min knowledge test! 🧠"), 2000);
    return;
  }

  if (scoreEl) scoreEl.textContent = data.total_score + '%';

  // Knowledge profile card
  const content = document.getElementById('knowledge-content');
  if (content && data.scores_by_category) {
    const cats = data.scores_by_category;
    const bars = Object.entries(cats).map(([cat, score]) => {
      const cls = score >= 70 ? 'high' : score >= 50 ? 'mid' : 'low';
      return `<div class="kb-row">
        <div class="kb-label">${cat}</div>
        <div class="kb-bar-wrap"><div class="kb-bar ${cls}" style="width:${score}%"></div></div>
        <div class="kb-score" style="color:${score>=70?'#00E5A0':score>=50?'#FFD166':'#FF4D6D'}">${score}%</div>
      </div>`;
    }).join('');
    content.innerHTML = `<div class="knowledge-bars">${bars}</div>
      <p style="font-size:0.75rem;color:var(--text-muted);margin-top:1rem;">Last taken: ${formatDateTime(data.taken_at)}</p>`;
  }

  // AI Analysis card
  if (data.ai_analysis) {
    const card = document.getElementById('ai-analysis-card');
    const aiText = document.getElementById('ai-analysis-content');
    if (card) card.style.display = '';
    if (aiText) aiText.textContent = data.ai_analysis;
  }
}

async function loadTasks() {
  const res = await apiFetch('/api/tasks/summary');
  if (!res || !res.ok) return;
  const summary = await res.json();

  const redEl = document.getElementById('stat-red');
  const yellowEl = document.getElementById('stat-yellow');
  if (redEl) redEl.textContent = summary.by_priority.red;
  if (yellowEl) yellowEl.textContent = summary.by_priority.yellow;

  const badge = document.getElementById('badge-tasks');
  if (badge && summary.by_priority.red > 0) badge.textContent = summary.by_priority.red;

  // Load priority tasks for the card
  const tasksRes = await apiFetch('/api/tasks/?status=todo');
  if (!tasksRes || !tasksRes.ok) return;
  const tasks = await tasksRes.json();

  const container = document.getElementById('priority-tasks-content');
  if (!container) return;

  if (tasks.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">✅</div><p>No pending tasks. Add your first task!</p><a href="/tasks" class="btn-primary">Add Task</a></div>';
    return;
  }

  // Show top 5 by priority
  const top = tasks.slice(0, 5);
  container.innerHTML = top.map(t => {
    const dueText = t.due_date ? `Due ${formatDate(t.due_date)}` : 'No due date';
    return `<div class="priority-task-item ${t.priority}" onclick="window.location='/tasks'">
      <div class="task-dot ${t.priority}"></div>
      <div>
        <div class="task-item-title">${escapeHtml(t.title)}</div>
        <div class="task-item-due">${dueText}</div>
      </div>
    </div>`;
  }).join('');

  if (tasks.length > 5) {
    container.innerHTML += `<a href="/tasks" style="font-size:0.8rem;color:var(--accent-purple);padding:0.5rem 0;display:block;text-align:center;">View all ${tasks.length} tasks →</a>`;
  }

  // Notify about urgent tasks
  if (summary.by_priority.red > 0) {
    setTimeout(() => showBubble(`⚠️ You have ${summary.by_priority.red} critical task(s)!`), 3000);
  }
}

async function loadNews() {
  const res = await apiFetch('/api/news/?limit=5');
  if (!res || !res.ok) return;
  const articles = await res.json();

  const docsRes = await apiFetch('/api/documents/');
  if (docsRes && docsRes.ok) {
    const docs = await docsRes.json();
    const docsEl = document.getElementById('stat-docs');
    if (docsEl) docsEl.textContent = docs.length;
  }

  const container = document.getElementById('news-preview-content');
  if (!container) return;

  if (!articles.length) {
    container.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:1rem;">Fetching latest news… Refresh to load!</p>';
    return;
  }

  container.innerHTML = `<div class="news-preview-grid">
    ${articles.map(a => `
      <a class="news-preview-item" href="${escapeHtml(a.url)}" target="_blank" rel="noopener">
        <span class="news-source-badge">${escapeHtml(a.source)}</span>
        <div>
          <div class="news-preview-title">${escapeHtml(a.title)}</div>
          <div class="news-preview-date">${a.published_at ? timeAgo(a.published_at) : ''}</div>
        </div>
      </a>`).join('')}
  </div>`;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
