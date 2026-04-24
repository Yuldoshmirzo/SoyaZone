/* ═══════════════════════════════════════════════════════════
   app.js — Shared logic: auth guard, sidebar, ARIA robot
   ═══════════════════════════════════════════════════════════ */

const API = '';  // same origin

// ── Token helpers ──────────────────────────────────────────
function getToken() { return localStorage.getItem('rc_token'); }
function setToken(t) { localStorage.setItem('rc_token', t); }
function getUser()  { try { return JSON.parse(localStorage.getItem('rc_user')); } catch { return null; } }
function setUser(u) { localStorage.setItem('rc_user', JSON.stringify(u)); }
function clearAuth() { localStorage.removeItem('rc_token'); localStorage.removeItem('rc_user'); }

function logout() {
  clearAuth();
  window.location.href = '/';
}

// ── Authenticated fetch ────────────────────────────────────
async function apiFetch(url, options = {}) {
  const token = getToken();
  options.headers = options.headers || {};
  if (token) options.headers['Authorization'] = `Bearer ${token}`;
  if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }
  const res = await fetch(API + url, options);
  if (res.status === 401) { clearAuth(); window.location.href = '/'; return null; }
  return res;
}

// ── Auth guard ─────────────────────────────────────────────
async function requireAuth() {
  if (!getToken()) { window.location.href = '/'; return null; }
  // Try to refresh user info
  const res = await apiFetch('/api/auth/me');
  if (!res || !res.ok) { clearAuth(); window.location.href = '/'; return null; }
  const user = await res.json();
  setUser(user);
  return user;
}

// ── Date helpers ───────────────────────────────────────────
function formatDate(d) {
  if (!d) return '';
  const dt = new Date(d);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
function formatDateTime(d) {
  if (!d) return '';
  const dt = new Date(d);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) +
         ' ' + dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
function timeAgo(d) {
  if (!d) return '';
  const now = new Date(), dt = new Date(d);
  const diff = now - dt;
  if (diff < 3600000) return Math.round(diff/60000) + 'm ago';
  if (diff < 86400000) return Math.round(diff/3600000) + 'h ago';
  return Math.round(diff/86400000) + 'd ago';
}

// ── Sidebar setup ──────────────────────────────────────────
function setupSidebar(user) {
  if (!user) return;
  const nameEl  = document.getElementById('sidebar-name');
  const roleEl  = document.getElementById('sidebar-role');
  const avatarEl = document.getElementById('sidebar-avatar');
  if (nameEl) nameEl.textContent = user.full_name || user.username;
  if (roleEl) roleEl.textContent = [user.role, user.department].filter(Boolean).join(' · ');
  if (avatarEl) {
    const letter = (user.full_name || user.username || '?')[0].toUpperCase();
    avatarEl.textContent = letter;
  }
}

// ── Topbar date + greeting ─────────────────────────────────
function setupTopbar(user) {
  const dateEl = document.getElementById('topbar-date');
  if (dateEl) {
    const now = new Date();
    dateEl.textContent = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  const greetEl = document.getElementById('greeting-badge');
  if (greetEl && user) {
    const h = new Date().getHours();
    const g = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    greetEl.textContent = `${g}, ${(user.full_name || user.username).split(' ')[0]}! 👋`;
  }
}

// ═══════════════════════════════════════════════════════════
//   ARIA ROBOT
// ═══════════════════════════════════════════════════════════
let ariaMessages = [];
let ariaChatOpen = false;
let robotBubbleTimer = null;
let currentUser = null;

const ARIA_BUBBLES = [
  "Need help? Just tap me! 😊",
  "Don't forget your priority tasks!",
  "Have you checked today's banking news?",
  "How about a quick knowledge check?",
  "Upload your regulations to ask me anything!",
  "I'm learning from your patterns every day 🧠",
  "Remember: compliance starts with awareness!",
  "You're doing great — keep it up! 🚀",
];

function initARIA(user) {
  currentUser = user;
  const robot = document.getElementById('aria-robot');
  const labelEl = document.getElementById('robot-label');
  const chatNameEl = document.getElementById('chat-robot-name');
  const robotName = user?.robot_name || 'ARIA';

  if (labelEl) labelEl.textContent = robotName;
  if (chatNameEl) chatNameEl.textContent = robotName;

  if (robot) robot.addEventListener('click', toggleChat);

  // Rotate bubble messages
  showRandomBubble();
  setInterval(showRandomBubble, 8000);

  // Load chat history
  loadChatHistory();
}

function showRandomBubble() {
  const el = document.getElementById('robot-bubble-text');
  const bubble = document.getElementById('robot-bubble');
  if (!el || !bubble) return;
  el.textContent = ARIA_BUBBLES[Math.floor(Math.random() * ARIA_BUBBLES.length)];
  bubble.classList.remove('hidden');
  clearTimeout(robotBubbleTimer);
  robotBubbleTimer = setTimeout(() => bubble.classList.add('hidden'), 4000);
}

function showBubble(text) {
  const el = document.getElementById('robot-bubble-text');
  const bubble = document.getElementById('robot-bubble');
  if (!el || !bubble) return;
  el.textContent = text;
  bubble.classList.remove('hidden');
  clearTimeout(robotBubbleTimer);
  robotBubbleTimer = setTimeout(() => bubble.classList.add('hidden'), 5000);
}

function toggleChat() {
  const panel = document.getElementById('aria-chat-panel');
  if (!panel) return;
  ariaChatOpen = !ariaChatOpen;
  panel.classList.toggle('hidden', !ariaChatOpen);
  if (ariaChatOpen) {
    setTimeout(() => document.getElementById('chat-input')?.focus(), 50);
  }
}

async function loadChatHistory() {
  const res = await apiFetch('/api/chat/history?limit=20');
  if (!res || !res.ok) return;
  const msgs = await res.json();
  const container = document.getElementById('chat-messages');
  if (!container) return;
  if (msgs.length === 0) {
    const user = currentUser;
    const name = user?.full_name?.split(' ')[0] || user?.username || 'there';
    const robotName = user?.robot_name || 'ARIA';
    appendChatMsg('assistant', `Hi ${name}! I'm ${robotName}, your banking AI assistant 🤖\n\nI can help you with compliance questions, explain banking regulations, assist with tasks, and more. What can I help you with today?`);
  } else {
    msgs.forEach(m => appendChatMsg(m.role, m.content, false));
  }
  scrollChatToBottom();
}

function appendChatMsg(role, content, animate = true) {
  const container = document.getElementById('chat-messages');
  if (!container) return;
  const div = document.createElement('div');
  div.className = `chat-msg ${role}${animate ? '' : ''}`;
  div.textContent = content;
  container.appendChild(div);
  if (animate) scrollChatToBottom();
}

function scrollChatToBottom() {
  const c = document.getElementById('chat-messages');
  if (c) c.scrollTop = c.scrollHeight;
}

async function sendChat() {
  const input = document.getElementById('chat-input');
  if (!input) return;
  const msg = input.value.trim();
  if (!msg) return;
  input.value = '';
  appendChatMsg('user', msg);

  // Typing indicator
  const typingDiv = document.createElement('div');
  typingDiv.className = 'chat-msg assistant typing';
  typingDiv.textContent = '…';
  const container = document.getElementById('chat-messages');
  if (container) { container.appendChild(typingDiv); scrollChatToBottom(); }

  const res = await apiFetch('/api/chat/', { method: 'POST', body: { message: msg, context: 'general' } });
  if (container && container.contains(typingDiv)) container.removeChild(typingDiv);

  if (res && res.ok) {
    const data = await res.json();
    appendChatMsg('assistant', data.reply);
    showBubble('Message sent! 💬');
  } else {
    appendChatMsg('assistant', 'Sorry, I had trouble connecting. Please try again!');
  }
}

function chatKeydown(e) { if (e.key === 'Enter') sendChat(); }

// ── Rename robot ───────────────────────────────────────────
function openRenameModal() {
  const modal = document.getElementById('rename-modal');
  const input = document.getElementById('robot-name-input');
  const user = currentUser;
  if (input) input.value = user?.robot_name || 'ARIA';
  if (modal) modal.classList.remove('hidden');
}
function closeRenameModal() {
  const modal = document.getElementById('rename-modal');
  if (modal) modal.classList.add('hidden');
}
async function saveRobotName() {
  const input = document.getElementById('robot-name-input');
  const name = input?.value.trim();
  if (!name) return;
  const res = await apiFetch('/api/auth/robot-name', { method: 'PATCH', body: { robot_name: name } });
  if (res && res.ok) {
    if (currentUser) currentUser.robot_name = name;
    setUser(currentUser);
    document.getElementById('robot-label').textContent = name;
    const chatName = document.getElementById('chat-robot-name');
    if (chatName) chatName.textContent = name;
    closeRenameModal();
    showBubble(`I'm ${name} now! Nice to meet you! 🎉`);
  }
}

// ── Particles background (auth page) ──────────────────────
function createParticles() {
  const container = document.getElementById('particles');
  if (!container) return;
  for (let i = 0; i < 40; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.cssText = `
      left: ${Math.random() * 100}%;
      top: ${100 + Math.random() * 20}%;
      animation-duration: ${4 + Math.random() * 8}s;
      animation-delay: ${Math.random() * 5}s;
      width: ${2 + Math.random() * 4}px;
      height: ${2 + Math.random() * 4}px;
      opacity: ${0.3 + Math.random() * 0.5};
      background: ${Math.random() > 0.5 ? '#6C63FF' : '#00D4FF'};
    `;
    container.appendChild(p);
  }
}
createParticles();
