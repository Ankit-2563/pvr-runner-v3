import { db, isConfigured } from '../lib/firebase.js';
import { getPlayer, playerHashFor } from '../lib/player.js';
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js';

const TOP_LIMIT = 10;
const USER_ROW = 11;
const tbody = document.querySelector('.leaderboard-table tbody');
const MEDAL_DIR = new URL('../../assets/ticket-chaser/ui/leaderboard/', import.meta.url);
const MEDAL_SRC = [1, 2, 3].map((n) => new URL(`${n}.png`, MEDAL_DIR).href);

let loaded = false;

export function initLeaderboard() {
  if (loaded) return;
  loaded = true;
  void load();
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function formatCity(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '—';
  return raw
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function isCurrentPlayer(entry, player) {
  if (!player?.mobile) return false;
  if (entry.mobile === player.mobile) return true;
  const hash = player.playerHash;
  return hash && entry.data.playerHash === hash;
}

function rankCellHtml(rank) {
  if (rank === '—') return '—';
  if (typeof rank === 'number' && rank <= 3) {
    return `<img class="leaderboard-medal" src="${MEDAL_SRC[rank - 1]}" alt="Rank ${rank}" width="16" height="16" decoding="async" draggable="false" />`;
  }
  return String(rank);
}

function renderRow(rank, data, { isYou = false, player = null } = {}) {
  const youLabel = isYou ? ' aria-label="Your rank"' : '';
  return `<tr class="${isYou ? 'leaderboard-table__row--you' : ''}"${youLabel}>
    <td class="leaderboard-table__cell leaderboard-table__cell--rank">${rankCellHtml(rank)}</td>
    <td>${escapeHtml(data.name)}${isYou ? '<span class="leaderboard-table__you-tag">You</span>' : ''}</td>
    <td>${escapeHtml(formatCity(data.city || (isYou && player?.city)))}</td>
    <td class="leaderboard-table__cell--score-n">${Number(data.score) || 0}</td>
  </tr>`;
}

function renderEmptyRow(rank) {
  return `<tr class="leaderboard-table__row--empty">
    <td class="leaderboard-table__cell leaderboard-table__cell--rank">${rank}</td>
    <td>—</td>
    <td>—</td>
    <td class="leaderboard-table__cell--score-n">—</td>
  </tr>`;
}

function needsIndex(error) {
  return error?.code === 'failed-precondition' || /requires an index/i.test(error?.message || '');
}

function timestampMs(ts) {
  if (!ts) return Number.MAX_SAFE_INTEGER;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return Number.MAX_SAFE_INTEGER;
}

function compareEntries(a, b) {
  const sa = Number(a.data().score) || 0;
  const sb = Number(b.data().score) || 0;
  if (sb !== sa) return sb - sa;
  return timestampMs(a.data().timestamp) - timestampMs(b.data().timestamp);
}

function docsToEntries(docs) {
  return docs.map((d, i) => ({
    rank: i + 1,
    data: d.data(),
    mobile: d.id,
  }));
}

/** Fast global rank: two indexed counts (needs firestore.indexes.json deployed). */
async function globalRankFor(playerData) {
  const score = Number(playerData.score) || 0;
  const ts = playerData.timestamp;
  const higher = (await getCountFromServer(
    query(collection(db, 'scores'), where('score', '>', score)),
  )).data().count;
  if (!ts) return higher + 1;

  try {
    const earlier = (await getCountFromServer(
      query(
        collection(db, 'scores'),
        where('score', '==', score),
        where('timestamp', '<', ts),
      ),
    )).data().count;
    return higher + earlier + 1;
  } catch (error) {
    if (!needsIndex(error)) throw error;
    console.warn(
      'Tie-break rank index missing — deploy: firebase deploy --only firestore:indexes',
      error.message,
    );
    return higher + 1;
  }
}

async function fetchTop10() {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'scores'),
        orderBy('score', 'desc'),
        orderBy('timestamp', 'asc'),
        limit(TOP_LIMIT),
      ),
    );
    return snap.docs;
  } catch (error) {
    if (!needsIndex(error)) throw error;
    const snap = await getDocs(
      query(collection(db, 'scores'), orderBy('score', 'desc'), limit(50)),
    );
    return [...snap.docs].sort(compareEntries).slice(0, TOP_LIMIT);
  }
}

async function load() {
  if (!tbody) return;
  if (!isConfigured) {
    tbody.innerHTML = '<tr><td colspan="4">Firebase not configured.</td></tr>';
    return;
  }
  try {
    const player = getPlayer();
    if (player?.mobile && !player.playerHash) {
      player.playerHash = await playerHashFor(player.mobile);
    }

    const [topDocs, playerSnap] = await Promise.all([
      fetchTop10(),
      player?.mobile ? getDoc(doc(db, 'scores', player.mobile)) : null,
    ]);

    const topEntries = docsToEntries(topDocs);
    let playerInTop = false;
    let playerData = null;
    let playerRank = '—';
    const rankP = playerSnap?.exists() ? globalRankFor(playerSnap.data()) : null;

    for (const entry of topEntries) {
      if (isCurrentPlayer(entry, player)) playerInTop = true;
    }

    if (playerSnap?.exists() && !playerInTop) {
      playerData = playerSnap.data();
      if (rankP) {
        try {
          playerRank = await rankP;
        } catch (rankError) {
          console.warn('Global rank unavailable', rankError);
        }
      }
    }

    const rows = [];

    for (const entry of topEntries) {
      rows.push(renderRow(entry.rank, entry.data, {
        isYou: isCurrentPlayer(entry, player),
        player,
      }));
    }

    for (let rank = topEntries.length + 1; rank <= TOP_LIMIT; rank++) {
      rows.push(renderEmptyRow(rank));
    }

    if (playerData) {
      rows.push(renderRow(playerRank, playerData, { isYou: true, player }));
    } else {
      rows.push(renderEmptyRow(USER_ROW));
    }

    tbody.innerHTML = rows.join('');
  } catch (error) {
    console.error('Leaderboard load failed', error);
    tbody.innerHTML = '<tr><td colspan="4">Could not load leaderboard.</td></tr>';
  }
}
