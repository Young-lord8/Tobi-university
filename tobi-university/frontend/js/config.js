// Base URL for the backend API. Same-origin because the Express server
// serves this frontend directly, but this can be changed if hosted separately.
const API_BASE = '/api';

function getToken() {
  return localStorage.getItem('tu_token');
}
function getUser() {
  try { return JSON.parse(localStorage.getItem('tu_user') || 'null'); }
  catch { return null; }
}
function setSession(token, user) {
  localStorage.setItem('tu_token', token);
  localStorage.setItem('tu_user', JSON.stringify(user));
}
function clearSession() {
  localStorage.removeItem('tu_token');
  localStorage.removeItem('tu_user');
}
function requireRole(role) {
  const user = getUser();
  if (!getToken() || !user || user.role !== role) {
    window.location.href = 'index.html';
    return null;
  }
  return user;
}

// Wrapper around fetch that attaches the auth token and parses JSON.
async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (networkErr) {
    throw new Error('Could not reach the server. Check that the backend is running.');
  }

  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }

  if (res.status === 401) {
    clearSession();
    window.location.href = 'index.html';
    throw new Error(data.error || 'Session expired. Please log in again.');
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function toast(message, type = 'ok') {
  let wrap = document.querySelector('.toast-wrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.className = 'toast-wrap';
    document.body.appendChild(wrap);
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

function fmtMoney(n) {
  return '₦' + Number(n || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function logout() {
  clearSession();
  window.location.href = 'index.html';
}
