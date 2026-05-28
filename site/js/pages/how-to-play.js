import { saveCharacterChoice } from '../lib/character.js';
import { prefetchGame } from '../lib/prefetch.js';
import { goTo } from '../lib/screens.js';
import { startCameraFeed, stopCameraFeed } from '../game/camera-feed.js';

const warmupVideo = document.getElementById('rules-camera-warmup');
const pickButtons = document.querySelectorAll('.rules-screen__pick-btn');

void startCameraFeed(warmupVideo);
prefetchGame();

window.addEventListener('pagehide', () => stopCameraFeed(warmupVideo));

function selectButton(btn) {
  for (const b of pickButtons) {
    const on = b === btn;
    b.classList.toggle('is-selected', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

pickButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectButton(btn);
    saveCharacterChoice(btn.dataset.character);
    prefetchGame();
    window.setTimeout(() => {
      void goTo('gameplay');
    }, 220);
  });
});
