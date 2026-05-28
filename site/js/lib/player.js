const STORAGE_KEY = 'pvr-runner-player';
const HASH_SALT = 'pvr-runner-2026';

/** Deterministic public id derived from mobile — 10 hex chars of SHA-256(mobile + salt). */
export async function playerHashFor(mobile) {
  const digits = String(mobile).replace(/\D/g, '');
  const buf = new TextEncoder().encode(digits + HASH_SALT);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash, 0, 5))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export function savePlayer(player) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(player));
}

export function getPlayer() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}
