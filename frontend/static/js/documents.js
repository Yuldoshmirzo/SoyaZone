// documents.js — Regulations AI page

let userDocuments = [];

(async function() {
  const user = await requireAuth();
  if (!user) return;
  setupSidebar(user);
  const dateEl = document.getElementById('topbar-date');
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString('en-GB', {weekday:'long',day:'numeric',month:'long',year:'numeric'});
  initARIA(user);
  loadDocuments();
})();

async function loadDocuments() {
  const res = await apiFetch('/api/documents/');
  if (!res || !res.ok) return;
  userDocuments = await res.json();
  renderDocList();
}

function renderDocList() {
  const list = document.getElementById('doc-list');
  if (!list) return;
  if (userDocuments.length === 0) {
    list.innerHTML = '<p style="font-size:0.82rem;color:var(--text-muted);text-align:center;padding:1rem;">No documents yet.<br/>Upload your first regulation!</p>';
    return;
  }
  list.innerHTML = userDocuments.map(d => {
    const icon = d.file_type === 'pdf' ? '📕' : '📄';
    const size = d.file_size ? (d.file_size / 1024).toFixed(0) + ' KB' : '';
    return `<div class="doc-item">
      <span class="doc-icon">${icon}</span>
      <div class="doc-info">
        <div class="doc-name" title="${escapeHtml(d.filename)}">${escapeHtml(d.original_filename)}</div>
        <div class="doc-meta">${d.total_chunks > 0 ? d.total_chunks+' sections' : 'Processing…'} · ${size}</div>
      </div>
      <button class="doc-delete" onclick="deleteDoc(${d.id})" title="Delete">🗑️</button>
    </div>`;
  }).join('');
}

// ── Upload ─────────────────────────────────────────────────
function handleDragOver(e) {
  e.preventDefault();
  document.getElementById('upload-zone').classList.add('dragging');
}
function handleDragLeave(e) {
  document.getElementById('upload-zone').classList.remove('dragging');
}
function handleDrop(e) {
  e.preventDefault();
  document.getElementById('upload-zone').classList.remove('dragging');
  const file = e.dataTransfer.files[0];
  if (file) uploadFile(file);
}
function handleFileSelect(e) {
  const file = e.target.files[0];
  if (file) uploadFile(file);
  e.target.value = '';
}

async function uploadFile(file) {
  const allowed = ['pdf','txt'];
  const ext = file.name.rsplit ? file.name.rsplit('.',1)[0] : file.name.split('.').pop().toLowerCase();
  const actualExt = file.name.split('.').pop().toLowerCase();
  if (!allowed.includes(actualExt)) {
    alert('Only PDF and TXT files are supported.');
    return;
  }

  const progressWrap = document.getElementById('upload-progress');
  const progressBar  = document.getElementById('progress-bar');
  const progressText = document.getElementById('progress-text');

  progressWrap.classList.remove('hidden');
  progressBar.style.width = '20%';
  progressText.textContent = `Uploading "${file.name}"…`;

  const formData = new FormData();
  formData.append('file', file);

  const token = localStorage.getItem('rc_token');
  let res;
  try {
    progressBar.style.width = '50%';
    res = await fetch('/api/documents/upload', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` },
      body: formData
    });
  } catch {
    progressText.textContent = 'Upload failed. Check connection.';
    return;
  }

  progressBar.style.width = '80%';

  if (!res.ok) {
    const d = await res.json();
    progressText.textContent = 'Error: ' + (d.detail || 'Upload failed');
    setTimeout(() => progressWrap.classList.add('hidden'), 3000);
    return;
  }

  const data = await res.json();
  progressBar.style.width = '100%';
  progressText.textContent = `✅ ${data.filename} — ${data.chunks} sections indexed!`;
  showBubble(`"${file.name}" uploaded and indexed! 📄`);

  setTimeout(() => {
    progressWrap.classList.add('hidden');
    progressBar.style.width = '0%';
  }, 3000);

  loadDocuments();
}

async function deleteDoc(id) {
  if (!confirm('Remove this document? All indexed content will be deleted.')) return;
  const res = await apiFetch(`/api/documents/${id}`, { method:'DELETE' });
  if (res && res.ok) {
    userDocuments = userDocuments.filter(d=>d.id!==id);
    renderDocList();
    showBubble('Document removed 🗑️');
  }
}

// ── Q&A ────────────────────────────────────────────────────
function askExample(btn) {
  const input = document.getElementById('qa-input');
  if (input) {
    input.value = btn.textContent;
    submitQuery();
  }
}

function qaKeydown(e) { if (e.key === 'Enter') submitQuery(); }

async function submitQuery() {
  const input = document.getElementById('qa-input');
  const submitBtn = document.getElementById('qa-submit-btn');
  const question = input?.value.trim();
  if (!question) return;

  input.value = '';
  submitBtn.disabled = true;
  submitBtn.textContent = '…';

  // Clear welcome if present
  const welcomeEl = document.querySelector('.qa-welcome');
  if (welcomeEl) welcomeEl.remove();

  appendQaMsg('user', question);

  // Typing indicator
  const typingId = 'qa-typing-' + Date.now();
  const container = document.getElementById('qa-messages');
  const typingDiv = document.createElement('div');
  typingDiv.id = typingId;
  typingDiv.className = 'qa-msg assistant';
  typingDiv.innerHTML = '<div class="qa-msg-role">ARIA</div><div class="qa-msg-text">Searching your documents…</div>';
  container.appendChild(typingDiv);
  container.scrollTop = container.scrollHeight;

  const res = await apiFetch('/api/documents/query', {
    method: 'POST',
    body: { question, document_ids: [] }
  });

  // Remove typing
  const typingEl = document.getElementById(typingId);
  if (typingEl) typingEl.remove();

  submitBtn.disabled = false;
  submitBtn.textContent = 'Ask →';

  if (!res || !res.ok) {
    appendQaMsg('assistant', '⚠️ Failed to query documents. Please try again.', []);
    return;
  }
  const data = await res.json();
  appendQaMsg('assistant', data.answer, data.sources || []);
  showBubble('Answer found! 🔍');
}

function appendQaMsg(role, text, sources = []) {
  const container = document.getElementById('qa-messages');
  if (!container) return;

  const div = document.createElement('div');
  div.className = `qa-msg ${role}`;

  let sourcesHtml = '';
  if (sources && sources.length > 0) {
    sourcesHtml = `<div class="qa-sources">Sources: ${sources.map(s => `<span class="qa-source-tag">📎 ${escapeHtml(s)}</span>`).join('')}</div>`;
  }

  div.innerHTML = `
    <div class="qa-msg-role">${role === 'user' ? 'You' : 'ARIA'}</div>
    <div class="qa-msg-text">${escapeHtml(text)}</div>
    ${sourcesHtml}
  `;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
