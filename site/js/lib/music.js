const MUSIC_DIR = new URL('../../assets/ticket-chaser/ui/leaderboard/', import.meta.url);
const STORAGE_KEY = 'pvr-runner-music-on';
const SRC = {
  part1: new URL('Part 1.mpeg', MUSIC_DIR).href,
  part2: new URL('Part 2.mpeg', MUSIC_DIR).href,
};

let audio;
let active;
let muted = sessionStorage.getItem(STORAGE_KEY) === '0';

function getAudio() {
  if (!audio) {
    audio = new Audio();
    audio.loop = true;
  }
  return audio;
}

const ICON_ON =
  '<svg class="music-toggle__icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.74 2.5-2.26 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>';
const ICON_OFF =
  '<svg class="music-toggle__icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25 1.27-1.27L4.27 3zM12 4 9.91 6.09 12 8.18V4z"/></svg>';

function syncToggle(btn) {
  const on = !muted;
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.setAttribute('aria-label', on ? 'Turn audio off' : 'Turn audio on');
  btn.innerHTML = on ? ICON_ON : ICON_OFF;
  btn.classList.toggle('music-toggle--off', !on);
}

export function setMusicMuted(value) {
  muted = value;
  sessionStorage.setItem(STORAGE_KEY, muted ? '0' : '1');
  const el = getAudio();
  if (muted) {
    el.pause();
    return;
  }
  if (active) {
    const attempt = el.play();
    if (attempt?.catch) {
      attempt.catch(() => {
        const unlock = () => el.play().catch(() => {});
        document.addEventListener('pointerdown', unlock, { once: true });
        document.addEventListener('touchstart', unlock, { once: true });
      });
    }
  }
}

export function playMusic(track) {
  if (!SRC[track]) return;
  const el = getAudio();
  const sameTrack = active === track;
  active = track;
  if (el.src !== SRC[track]) el.src = SRC[track];
  if (muted) return;
  if (sameTrack && !el.paused) return;
  const attempt = el.play();
  if (attempt?.catch) {
    attempt.catch(() => {
      const unlock = () => el.play().catch(() => {});
      document.addEventListener('pointerdown', unlock, { once: true });
      document.addEventListener('touchstart', unlock, { once: true });
    });
  }
}

export function mountMusicToggle() {
  const btn = document.getElementById('music-toggle');
  if (!btn) return;
  syncToggle(btn);
  btn.addEventListener('click', () => {
    setMusicMuted(!muted);
    syncToggle(btn);
  });
}

const track = document.documentElement.dataset.music;
if (track) playMusic(track);
mountMusicToggle();
