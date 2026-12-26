import { FIREBASE_URL } from './config.js?v=3';

export function safeGetStorage(key, fallback = '') {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
export function safeSetStorage(key, val) {
  try { localStorage.setItem(key, val); } catch {}
}
export function safeRemoveStorage(key) {
  try { localStorage.removeItem(key); } catch {}
}

export function cleanUser(u) {
  return (u || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
}

export async function hashPass(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('gamehub_' + str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function fbGet(path) {
  const res = await fetch(`${FIREBASE_URL}/${path}.json`);
  return res.json();
}

export async function fbPut(path, body) {
  await fetch(`${FIREBASE_URL}/${path}.json`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

export async function fbPost(path, body) {
  await fetch(`${FIREBASE_URL}/${path}.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

export async function fbDelete(path) {
  await fetch(`${FIREBASE_URL}/${path}.json`, { method: 'DELETE' });
}

export async function pingOnline(user, game = 'hub') {
  if (!user) return;
  try {
    await Promise.all([
      fbPut(`hub_users/${user}/lastSeen`, Date.now()),
      fbPut(`hub_users/${user}/currentGame`, game)
    ]);
  } catch {}
}