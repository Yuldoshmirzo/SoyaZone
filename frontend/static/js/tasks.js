// tasks.js — Task Manager page

let allTasks = [];
let currentFilter = 'all';
let editingTaskId = null;
let detailTaskId = null;
let selectedPriority = 'green';

(async function() {
  const user = await requireAuth();
  if (!user) return;
  setupSidebar(user);
  const dateEl = document.getElementById('topbar-date');
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString('en-GB', {weekday:'long',day:'numeric',month:'long',year:'numeric'});
  initARIA(user);
  loadTasks();
})();

async function loadTasks() {
  const res = await apiFetch('/api/tasks/');
  if (!res || !res.ok) return;
  allTasks = await res.json();
  renderTasks();
  updateSummary();
}

function updateSummary() {
  document.getElementById('count-red').textContent    = allTasks.filter(t=>t.priority==='red'&&t.status!=='done').length;
  document.getElementById('count-yellow').textContent = allTasks.filter(t=>t.priority==='yellow'&&t.status!=='done').length;
  document.getElementById('count-green').textContent  = allTasks.filter(t=>t.priority==='green'&&t.status!=='done').length;
  document.getElementById('count-done').textContent   = allTasks.filter(t=>t.status==='done').length;
}

function filterTasks(f, btn) {
  currentFilter = f;
  document.querySelectorAll('.filter-btn').forEach(b=>b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderTasks();
}

function renderTasks() {
  const board = document.getElementById('tasks-board');
  if (!board) return;

  let tasks = allTasks;
  if (currentFilter !== 'all') tasks = tasks.filter(t => t.status === currentFilter);

  if (tasks.length === 0) {
    board.innerHTML = `<div class="empty-state">
      <div class="empty-icon">📋</div>
      <p>No tasks yet. Create your first task to get started!</p>
      <button class="btn-primary" onclick="openTaskModal()">+ Add First Task</button>
    </div>`;
    return;
  }

  board.innerHTML = tasks.map(t => {
    const dueText = t.due_date ? formatDate(t.due_date) : '';
    const now = new Date();
    const isOverdue = t.due_date && new Date(t.due_date) < now && t.status !== 'done';
    const priorityIcon = { red:'🔴', yellow:'🟡', green:'🟢' }[t.priority] || '';

    return `<div class="task-card ${t.priority} ${t.status==='done'?'done':''}" onclick="openTaskDetail(${t.id})">
      <div class="task-card-main">
        <div class="task-card-title">${priorityIcon} ${escapeHtml(t.title)}</div>
        ${t.description ? `<div class="task-card-desc">${escapeHtml(t.description.substring(0,80))}${t.description.length>80?'…':''}</div>` : ''}
        <div class="task-card-meta">
          <span class="task-status-badge ${t.status}">${statusLabel(t.status)}</span>
          ${dueText ? `<span class="task-due-label ${isOverdue?'overdue':''}">${isOverdue?'⚠️ Overdue: ':'📅 '}${dueText}</span>` : ''}
        </div>
      </div>
      <button onclick="event.stopPropagation();quickDone(${t.id})" style="font-size:1.3rem;padding:0.25rem;opacity:0.5;transition:opacity 0.2s" title="Mark done" onmouseover="this.style.opacity=1" onmouseout="this.style.opacity=0.5">${t.status==='done'?'✅':'⬜'}</button>
    </div>`;
  }).join('');
}

function statusLabel(s) {
  return { todo:'📋 To Do', in_progress:'⚡ In Progress', done:'✅ Done' }[s] || s;
}

async function quickDone(id) {
  const task = allTasks.find(t=>t.id===id);
  if (!task) return;
  const newStatus = task.status === 'done' ? 'todo' : 'done';
  const res = await apiFetch(`/api/tasks/${id}`, { method:'PATCH', body:{status:newStatus} });
  if (res && res.ok) {
    const updated = await res.json();
    allTasks = allTasks.map(t=>t.id===id?updated:t);
    renderTasks();
    updateSummary();
    showBubble(newStatus==='done' ? '✅ Task completed! Great work!' : '📋 Task reopened!');
  }
}

// ── Task modal ─────────────────────────────────────────────
function openTaskModal(taskId = null) {
  editingTaskId = taskId;
  const modal = document.getElementById('task-modal');
  const title = document.getElementById('task-modal-title');
  const saveBtn = document.getElementById('save-task-btn');

  if (taskId) {
    const task = allTasks.find(t=>t.id===taskId);
    if (!task) return;
    document.getElementById('task-title').value = task.title;
    document.getElementById('task-desc').value = task.description || '';
    document.getElementById('task-due').value = task.due_date ? task.due_date.slice(0,16) : '';
    selectPriority(task.priority, null);
    title.textContent = 'Edit Task';
    saveBtn.textContent = 'Save Changes';
  } else {
    document.getElementById('task-title').value = '';
    document.getElementById('task-desc').value = '';
    document.getElementById('task-due').value = '';
    selectPriority('green', null);
    title.textContent = 'Add New Task';
    saveBtn.textContent = 'Create Task';
  }

  document.getElementById('task-error').textContent = '';
  modal.classList.remove('hidden');
  setTimeout(() => document.getElementById('task-title').focus(), 50);
}

function closeTaskModal() {
  document.getElementById('task-modal').classList.add('hidden');
  editingTaskId = null;
}

function selectPriority(priority, _btn) {
  selectedPriority = priority;
  document.querySelectorAll('.priority-option').forEach(el => {
    el.classList.remove('active-priority');
  });
  document.querySelectorAll('.priority-option').forEach(el => {
    if (el.querySelector('input')?.value === priority) {
      el.classList.add('active-priority', priority);
    }
  });
}

async function saveTask() {
  const titleVal = document.getElementById('task-title').value.trim();
  const errEl = document.getElementById('task-error');
  if (!titleVal) { errEl.textContent = 'Title is required.'; return; }
  errEl.textContent = '';

  const payload = {
    title: titleVal,
    description: document.getElementById('task-desc').value.trim() || null,
    priority: selectedPriority,
    due_date: document.getElementById('task-due').value || null,
  };

  let res;
  if (editingTaskId) {
    res = await apiFetch(`/api/tasks/${editingTaskId}`, { method:'PATCH', body: payload });
  } else {
    res = await apiFetch('/api/tasks/', { method:'POST', body: payload });
  }

  if (!res || !res.ok) {
    const d = await res?.json();
    errEl.textContent = d?.detail || 'Failed to save task.';
    return;
  }

  const saved = await res.json();
  if (editingTaskId) {
    allTasks = allTasks.map(t=>t.id===editingTaskId?saved:t);
    showBubble('Task updated! ✏️');
  } else {
    allTasks.unshift(saved);
    showBubble('New task created! 📋');
    if (saved.priority === 'red') setTimeout(() => showBubble('⚠️ Critical task added — tackle it first!'), 2000);
  }

  closeTaskModal();
  renderTasks();
  updateSummary();
}

// ── Task detail modal ──────────────────────────────────────
function openTaskDetail(id) {
  const task = allTasks.find(t=>t.id===id);
  if (!task) return;
  detailTaskId = id;

  const priorityColors = { red:'rgba(255,77,109,0.2)', yellow:'rgba(255,209,102,0.2)', green:'rgba(0,229,160,0.2)' };
  const priorityTextColors = { red:'#FF4D6D', yellow:'#FFD166', green:'#00E5A0' };
  const priorityLabels = { red:'🔴 Critical', yellow:'🟡 Medium', green:'🟢 Low' };

  document.getElementById('detail-priority-badge').textContent = priorityLabels[task.priority];
  document.getElementById('detail-priority-badge').style.background = priorityColors[task.priority];
  document.getElementById('detail-priority-badge').style.color = priorityTextColors[task.priority];

  document.getElementById('detail-title').textContent = task.title;
  document.getElementById('detail-desc').textContent = task.description || 'No description provided.';

  const meta = [];
  if (task.due_date) meta.push(`📅 Due: ${formatDateTime(task.due_date)}`);
  meta.push(`📌 Created: ${formatDateTime(task.created_at)}`);
  if (task.completed_at) meta.push(`✅ Done: ${formatDateTime(task.completed_at)}`);
  document.getElementById('detail-meta').textContent = meta.join('  ·  ');

  const aiNotes = document.getElementById('detail-ai-notes');
  if (task.ai_notes) {
    aiNotes.innerHTML = `<strong style="color:var(--accent-cyan);font-size:0.8rem;">🤖 ARIA's Tip</strong><br>${escapeHtml(task.ai_notes)}`;
    aiNotes.style.display = '';
  } else {
    aiNotes.style.display = 'none';
  }

  const statusSelect = document.getElementById('detail-status-select');
  if (statusSelect) statusSelect.value = task.status;

  document.getElementById('task-detail-modal').classList.remove('hidden');
}

function closeTaskDetail() {
  document.getElementById('task-detail-modal').classList.add('hidden');
  detailTaskId = null;
}

async function updateTaskStatus() {
  if (!detailTaskId) return;
  const newStatus = document.getElementById('detail-status-select').value;
  const res = await apiFetch(`/api/tasks/${detailTaskId}`, { method:'PATCH', body:{status:newStatus} });
  if (res && res.ok) {
    const updated = await res.json();
    allTasks = allTasks.map(t=>t.id===detailTaskId?updated:t);
    renderTasks();
    updateSummary();
    showBubble(newStatus==='done'?'✅ Task done! Awesome!':'Status updated!');
  }
}

function editTask() {
  closeTaskDetail();
  openTaskModal(detailTaskId);
}

async function deleteCurrentTask() {
  if (!detailTaskId) return;
  if (!confirm('Delete this task? This cannot be undone.')) return;
  const res = await apiFetch(`/api/tasks/${detailTaskId}`, { method:'DELETE' });
  if (res && res.ok) {
    allTasks = allTasks.filter(t=>t.id!==detailTaskId);
    closeTaskDetail();
    renderTasks();
    updateSummary();
    showBubble('Task deleted 🗑️');
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
