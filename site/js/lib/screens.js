import { playMusic } from './music.js';

const SCREENS = [
  'intro',
  'registration',
  'instructions',
  'gameplay',
  'win',
  'lose',
  'leaderboard',
];

const MUSIC = {
  intro: 'part1',
  registration: 'part1',
  instructions: 'part1',
  gameplay: 'part2',
  win: 'part1',
  lose: 'part1',
  leaderboard: 'part1',
};

const TITLES = {
  intro: 'PVR INOX · The Ticket Chaser',
  registration: 'Register · The Ticket Chaser',
  instructions: 'How to play · The Ticket Chaser',
  gameplay: 'Gameplay · The Ticket Chaser',
  win: 'Good one · The Ticket Chaser',
  lose: 'Game over · The Ticket Chaser',
  leaderboard: 'Leaderboard · The Ticket Chaser',
};

let gameLoaded = false;

function afterShow(name) {
  if (name === 'win' || name === 'lose') {
    void import('../pages/win.js').then((m) => m.initResults(name));
  }
  if (name === 'leaderboard') {
    void import('../pages/leaderboard.js').then((m) => m.initLeaderboard());
  }
}

export function showScreen(name) {
  if (!SCREENS.includes(name)) return;
  for (const el of document.querySelectorAll('[data-screen]')) {
    const on = el.dataset.screen === name;
    if (!on && el.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    el.classList.toggle('is-active', on);
    el.hidden = !on;
    el.inert = !on;
    if (on) el.removeAttribute('aria-hidden');
    else el.setAttribute('aria-hidden', 'true');
  }
  document.documentElement.dataset.music = MUSIC[name];
  document.title = TITLES[name];
  playMusic(MUSIC[name]);
  afterShow(name);
}

export async function goTo(name) {
  if (name === 'gameplay') {
    if (gameLoaded) {
      sessionStorage.setItem('pvr-runner-screen', 'gameplay');
      location.reload();
      return;
    }
    gameLoaded = true;
    showScreen('gameplay');
    await import('../game/scene.js');
    return;
  }
  showScreen(name);
}

export function bootScreen(name) {
  if (name === 'gameplay') {
    gameLoaded = true;
    showScreen('gameplay');
    return import('../game/scene.js');
  }
  showScreen(name);
  return Promise.resolve();
}

export function bindScreenNav() {
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-goto]');
    if (!el) return;
    event.preventDefault();
    void goTo(el.dataset.goto);
  });
}
