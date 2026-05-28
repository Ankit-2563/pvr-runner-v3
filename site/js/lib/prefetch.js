const HERE = new URL('./', import.meta.url);
const ASSETS_BASE = new URL('../../assets/ticket-chaser/', HERE);

const UI_ASSETS = [
  'ui/intro/intro-bg.webp',
  'ui/intro/instructions-bg.webp',
  'ui/intro/bg-w-o-flag.webp',
  'ui/intro/greate score.png',
  'ui/intro/s1-bg.webp',
  'ui/intro/s1-button.webp',
  'ui/intro/flags.webp',
  'ui/intro/pvr-inox-logo.webp',
  'ui/intro/choose.webp',
  'ui/intro/instructions.webp',
  'ui/registration/name.webp',
  'ui/registration/city.webp',
  'ui/registration/mobile.webp',
  'ui/registration/boy.webp',
  'ui/registration/girl.webp',
  'ui/registration/s2-button.webp',
  'ui/results/s4-win-confetti.webp',
  'ui/results/s4-win-golden-ticket.webp',
  'ui/results/s4-win-logo.webp',
  'ui/results/s4-lose-logo.webp',
  'ui/results/s4-play-again.webp',
  'ui/results/s4-view-leaderboard.webp',
  'ui/results/s6-lose-popcorn.webp',
  'ui/leaderboard/1.png',
  'ui/leaderboard/2.png',
  'ui/leaderboard/3.png',
  'ui/leaderboard/8.webp',
  'ui/leaderboard/coke.webp',
  'ui/leaderboard/popcorn.webp',
  'ui/shared/ticket1.png',
  'ui/shared/ticket2.png',
  'ui/shared/ticket3.png',
  'ui/shared/ticket4.png',
  'ui/shared/ticket5.png',
  'ui/shared/ticket6.png',
  'ui/shared/ticket7.png',
  'ui/shared/ticket8.png',
  'ui/shared/ticket9.png',
  'ui/shared/ticket10.png',
];

const GAME_ASSETS = [
  '3d/scene.glb',
];

const GAME_MODULES = [
  '../game/scene.js',
  '../game/bloom-pipeline.js',
  '../game/area-light.js',
  '../game/camera-feed.js',
  '../game/environment.js',
];

const THREE_CDN = [
  'https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/loaders/GLTFLoader.js',
  'https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/postprocessing/EffectComposer.js',
  'https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/postprocessing/RenderPass.js',
  'https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/postprocessing/UnrealBloomPass.js',
  'https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/postprocessing/OutputPass.js',
  'https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/lights/RectAreaLightUniformsLib.js',
];

const seen = new Set();

function prefetch(href, asAttr) {
  if (seen.has(href)) return;
  seen.add(href);
  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.href = href;
  if (asAttr) link.as = asAttr;
  if (href.startsWith('http')) link.crossOrigin = 'anonymous';
  document.head.appendChild(link);
}

function whenIdle(fn) {
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(fn, { timeout: 1500 });
  } else {
    setTimeout(fn, 600);
  }
}

function prefetchUi() {
  for (const path of UI_ASSETS) prefetch(new URL(path, ASSETS_BASE).href, 'image');
}

export function prefetchGame() {
  for (const path of GAME_ASSETS) prefetch(new URL(path, ASSETS_BASE).href);
  for (const path of GAME_MODULES) prefetch(new URL(path, HERE).href, 'script');
  for (const url of THREE_CDN) prefetch(url, 'script');
}

whenIdle(prefetchUi);
