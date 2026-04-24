// auth.js — Login & Registration page logic

function switchTab(tab) {
  document.getElementById('form-login').classList.toggle('active', tab === 'login');
  document.getElementById('form-register').classList.toggle('active', tab === 'register');
  document.getElementById('tab-login').classList.toggle('active', tab === 'login');
  document.getElementById('tab-register').classList.toggle('active', tab === 'register');
}

function setLoading(btnId, loaderId, loading) {
  const btn = document.getElementById(btnId);
  const ldr = document.getElementById(loaderId) || btn?.querySelector('.btn-loader');
  const txt = btn?.querySelector('.btn-text');
  if (!btn) return;
  btn.disabled = loading;
  if (txt) txt.style.opacity = loading ? '0.5' : '1';
  if (ldr) ldr.classList.toggle('hidden', !loading);
}

async function handleLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById('login-error');
  errEl.textContent = '';
  setLoading('login-btn', null, true);

  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;

  const body = new URLSearchParams({ username, password });
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    const data = await res.json();
    if (!res.ok) {
      errEl.textContent = data.detail || 'Login failed. Please try again.';
      setLoading('login-btn', null, false);
      return;
    }
    localStorage.setItem('rc_token', data.access_token);
    localStorage.setItem('rc_user', JSON.stringify(data.user));

    // Check if first time (no assessment)
    window.location.href = '/dashboard';
  } catch {
    errEl.textContent = 'Network error. Please try again.';
    setLoading('login-btn', null, false);
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const errEl = document.getElementById('reg-error');
  errEl.textContent = '';
  setLoading('reg-btn', null, true);

  const payload = {
    username: document.getElementById('reg-username').value.trim(),
    email: document.getElementById('reg-email').value.trim(),
    full_name: document.getElementById('reg-fullname').value.trim(),
    password: document.getElementById('reg-password').value,
    department: document.getElementById('reg-department').value.trim() || null,
    role: document.getElementById('reg-role').value.trim() || null,
  };

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      errEl.textContent = data.detail || 'Registration failed. Please try again.';
      setLoading('reg-btn', null, false);
      return;
    }
    localStorage.setItem('rc_token', data.access_token);
    localStorage.setItem('rc_user', JSON.stringify(data.user));
    // New users go straight to assessment
    window.location.href = '/assessment';
  } catch {
    errEl.textContent = 'Network error. Please try again.';
    setLoading('reg-btn', null, false);
  }
}

// Redirect if already logged in
(function() {
  const token = localStorage.getItem('rc_token');
  if (token) window.location.href = '/dashboard';
})();
