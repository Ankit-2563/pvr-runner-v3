import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { setupAreaLightFromGltf } from './area-light.js';
import { startCameraFeed, stopCameraFeed } from './camera-feed.js';
import { fixPathHdriMaterials } from './environment.js';
import { createBloomComposer } from './bloom-pipeline.js';
import { db, isConfigured as firebaseReady } from '../lib/firebase.js';
import { getCharacterChoice } from '../lib/character.js';
import { getPlayer, playerHashFor, savePlayer } from '../lib/player.js';
import {
  doc,
  runTransaction,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js';

const SCENE_GLB_URL = new URL('../../assets/ticket-chaser/3d/scene.glb', import.meta.url);
/** RectAreaLight power — tune to match Blender viewport (Watts do not map 1:1). */
const AREA_LIGHT_INTENSITY = 2;

const BULB_SPHERE_EMISSION = 50;
const BULB_SPHERE_EMISSIVE = new THREE.Color(1, 0.5802642703056335, 0.03701207414269447);

const PATH_SEGMENT_LENGTH = 62.5;
const WORLD_SCROLL_SPEED = 24;
const PATH_SCROLL = {
  durationSeconds: PATH_SEGMENT_LENGTH / WORLD_SCROLL_SPEED,
  primary: { from: 0, to: PATH_SEGMENT_LENGTH },
  duplicate: { from: -PATH_SEGMENT_LENGTH, to: 0 },
};

/** Drag sensitivity (world units per CSS pixel) and ± clamp around character's start X. */
const DRAG_SENSITIVITY = 0.012;
const CHARACTER_X_LIMIT = 2.5;

const LOGO_SPAWN_GAP = 0.5;
const SPAWN_BLOCK_GAP = LOGO_SPAWN_GAP / 2;
const BONUS_COUNT = 8;
const BONUS_SPRITE_HEIGHT = 1.62;
const BONUS_ASSETS_URL = new URL('../../assets/ticket-chaser/ui/leaderboard/', import.meta.url);
const CART_SPAWN_GAP = 1;
const CART_SPAWN_WARMUP = 10;
const LOGO_SPEED = WORLD_SCROLL_SPEED;
const OBSTACLE_Z_START = -70;
const OBSTACLE_Z_END = 10;
const LOGO_LANES = [-2, 0, 2];
const LOGO_HIT_RADIUS = 1.5;
const LOGO_SCORE = 20;

const GAME_DURATION = 30;

const TICKET_COUNT = 10;
const TICKET_INTERVAL = GAME_DURATION / TICKET_COUNT;
const TICKET_SPRITE_HEIGHT = 1.2;
const TICKET_ASSETS_URL = new URL('../../assets/ticket-chaser/ui/shared/', import.meta.url);

const canvas = document.getElementById('game-canvas');
const cameraVideo = document.getElementById('camera-feed');
const loadStatus = document.getElementById('game-load-status');
const countdownEl = document.getElementById('game-countdown');
const hudEl = document.getElementById('game-hud');
const timerEl = document.getElementById('game-timer');
const scoreEl = document.getElementById('game-score');
const ticketsCollectedEl = document.getElementById('game-tickets-collected');

function updateHud() {
  const collected = ticketSpawnSchedule.filter((t) => t.caught).length;
  if (ticketsCollectedEl) {
    ticketsCollectedEl.textContent = String(collected).padStart(2, '0');
  }
  if (scoreEl) scoreEl.textContent = String(score);
}

function setHudVisible(visible) {
  if (hudEl) hudEl.hidden = !visible;
}

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);

const { composer, bloom } = createBloomComposer(renderer, scene, camera);

scene.add(new THREE.AmbientLight(0xffffff, 0.12));

let loadedRoot = null;
let areaLight = null;
/** @type {{ primary: THREE.Object3D, duplicate: THREE.Object3D }[]} */
let scrollTargets = [];
let animationMixer = null;
let animationRunning = false;
let animationStartTime = 0;
let gameRunning = false;
let gameStartTime = 0;
let dragEnabled = false;
let characterRoot = null;
let characterBaseX = 0;
let boyZ = 0;
let score = 0;
let dragActive = false;
let dragLastX = 0;
let logoTemplate = null;
let logoParent = null;
let logoZStart = 0;
let logoZEnd = 0;
let logoAnimOffsetAtGo = 0;
let lastLogoSpawnTime = Infinity;
let nextLogoSpawnTime = 0;
let logoFinalSpawned = false;
const logoInstances = [];
let bonusParent = null;
let cokeTexture = null;
let popcornTexture = null;
/** @type {{ type: string, time: number, spawned: boolean }[]} */
let bonusSpawnSchedule = [];
/** @type {{ obj: THREE.Sprite, spawn: number, passed?: boolean }[]} */
const bonusInstances = [];
let cartTemplate = null;
let cartParent = null;
let nextCartSpawnTime = 0;
let lastCartSpawnTime = Infinity;
let cartSceneStartTime = 0;
const cartInstances = [];
let ticketTextures = [];
let ticketParent = null;
/** @type {{ index: number, time: number, spawned: boolean, caught: boolean }[]} */
let ticketSpawnSchedule = [];
/** @type {{ obj: THREE.Sprite, spawn: number, passed?: boolean, index: number }[]} */
const ticketInstances = [];
const clock = new THREE.Clock();

function setLoadStatus(message, isError = false) {
  if (!loadStatus) return;
  loadStatus.textContent = message;
  loadStatus.hidden = !message;
  loadStatus.classList.toggle('gameplay-viewport__status--error', isError);
}

function isBulbSphereMaterial(material) {
  return material?.name === 'bulb_sphere';
}

function applyBulbMaterials(root) {
  root.traverse((child) => {
    if (!child.isMesh) return;

    const materials = Array.isArray(child.material) ? child.material : [child.material];
    const isBulb = materials.some(isBulbSphereMaterial);
    if (!isBulb) return;

    for (const material of materials) {
      if (!isBulbSphereMaterial(material)) continue;

      material.emissive.copy(BULB_SPHERE_EMISSIVE);
      material.emissiveIntensity = BULB_SPHERE_EMISSION;
      material.toneMapped = false;
      material.needsUpdate = true;
    }
  });
}

/** Invisible but depth-writing: hides 3D behind it and lets camera feed show through. */
function applyOccluderMaterials(root) {
  let count = 0;
  root.traverse((child) => {
    if (!child.isMesh || !/occluder/i.test(child.name)) return;
    child.material = new THREE.MeshBasicMaterial({ colorWrite: false });
    child.renderOrder = -1;
    count++;
  });
  if (!count) console.warn('No occluder meshes found (name must contain "occluder").');
}

function findExportedCamera(root, gltf) {
  let found = null;
  root.traverse((node) => {
    if (!found && node.isCamera) found = node;
  });
  if (!found) {
    const byName = root.getObjectByName('Camera');
    if (byName?.isCamera) found = byName;
  }
  if (!found && gltf.cameras?.length) {
    root.traverse((node) => {
      if (!found && node.camera) found = node;
    });
  }
  return found;
}

function syncGameCameraFromExported(exportedCamera) {
  exportedCamera.updateWorldMatrix(true, false);
  exportedCamera.getWorldPosition(camera.position);
  exportedCamera.getWorldQuaternion(camera.quaternion);
  if (exportedCamera.isPerspectiveCamera) {
    camera.fov = exportedCamera.fov;
    camera.zoom = exportedCamera.zoom;
    camera.near = exportedCamera.near;
    camera.far = exportedCamera.far;
    camera.focus = exportedCamera.focus;
  }
  camera.updateProjectionMatrix();
  exportedCamera.parent?.remove(exportedCamera);
}

function findCharacterAnimationClip(clips, characterId) {
  const unique = [];
  const seen = new Set();
  for (const clip of clips) {
    if (seen.has(clip.name)) continue;
    seen.add(clip.name);
    unique.push(clip);
  }

  if (characterId === 'girl') {
    const girlRunning =
      unique.find((clip) => /^girl-running$/i.test(clip.name)) ??
      unique.find((clip) => /girl.*running/i.test(clip.name));
    if (girlRunning) return { clip: girlRunning, isMixamo: false };
  }

  const running =
    unique.find((clip) => /^running$/i.test(clip.name)) ??
    unique.find((clip) => /running/i.test(clip.name));
  if (running) return { clip: running, isMixamo: false };

  const mixamo = unique.find((clip) => clip.name.includes('mixamo'));
  if (mixamo) {
    return { clip: mixamo, isMixamo: true };
  }

  const fallback = unique[0];
  return fallback ? { clip: fallback, isMixamo: false } : null;
}

function clipRunInPlace(clip) {
  const tracks = clip.tracks.filter((track) => !track.name.endsWith('.position'));
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/** Mixamo/glTF frame 0 is often a bind pose — loop run from frame 1. */
const CHARACTER_ANIM_FPS = 30;
const CHARACTER_ANIM_START_FRAME = 1;

function clipFromFrameOne(clip) {
  const endFrame = Math.max(
    CHARACTER_ANIM_START_FRAME + 1,
    Math.round(clip.duration * CHARACTER_ANIM_FPS),
  );
  return THREE.AnimationUtils.subclip(
    clip,
    clip.name,
    CHARACTER_ANIM_START_FRAME,
    endFrame,
    CHARACTER_ANIM_FPS,
  );
}

function findCharacterGroup(root, id) {
  if (id === 'girl') {
    return root.getObjectByName('girl-model') ?? root.getObjectByName('girl');
  }
  return root.getObjectByName('boy-model') ?? root.getObjectByName('boy');
}

function resolveCharacterObject(object) {
  if (!object) return null;
  if (object.isSkinnedMesh) return object.parent;
  return object;
}

function getActiveCharacterGroup(root) {
  const choice = getCharacterChoice();
  const girl = findCharacterGroup(root, 'girl');
  const boy = findCharacterGroup(root, 'boy');
  if (choice === 'girl') {
    if (girl) return girl;
    console.warn('girl-model not found in scene.glb — using boy-model');
  }
  if (boy) return boy;
  if (girl) return girl;
  return null;
}

function applyCharacterVisibility(root) {
  const active = getActiveCharacterGroup(root);
  for (const id of ['boy', 'girl']) {
    const group = findCharacterGroup(root, id);
    if (!group) continue;
    const show = group === active;
    group.visible = show;
    group.traverse((child) => {
      child.visible = show;
    });
  }
  return active;
}

function findCharacterRoot(root) {
  const group = getActiveCharacterGroup(root);
  const resolved = resolveCharacterObject(group);
  if (resolved) return resolved;

  const byName = root.getObjectByName('Armature');
  if (byName) return resolveCharacterObject(byName);

  let skinnedMesh = null;
  root.traverse((child) => {
    if (!skinnedMesh && child.isSkinnedMesh) skinnedMesh = child;
  });
  return skinnedMesh?.parent ?? skinnedMesh;
}

function prepareCharacterMeshes(root) {
  const character = applyCharacterVisibility(root);
  if (!character) return;

  character.visible = true;
  character.traverse((child) => {
    child.visible = true;
    if (!child.isSkinnedMesh) return;
    child.frustumCulled = false;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (!material) continue;
      material.side = THREE.FrontSide;
      material.needsUpdate = true;
    }
  });
}

function setupArmatureAnimation(gltf, root) {
  const choice = getCharacterChoice();
  const activeGroup = getActiveCharacterGroup(root);
  if (!activeGroup) {
    console.warn('Character not found — re-export with boy-model or girl-model in scene.glb');
    return null;
  }
  if (!gltf.animations?.length) {
    console.warn('No animations in scene.glb');
    return null;
  }

  const selection = findCharacterAnimationClip(gltf.animations, choice);
  if (!selection) return null;

  let clip = selection.clip;
  if (selection.isMixamo) clip = clipRunInPlace(clip);
  clip = clipFromFrameOne(clip);

  const mixer = new THREE.AnimationMixer(activeGroup);
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopRepeat);
  action.play();
  mixer.update(0);
  return mixer;
}

function findPathObject(root) {
  return root.getObjectByName('Path') ?? root.getObjectByName('path');
}

function findCartsObject(root) {
  return root.getObjectByName('carts') ?? root.getObjectByName('Carts');
}

function lerpZ(object, from, to, progress) {
  object.position.z = from + (to - from) * progress;
}

/** Duplicate one object and tile it on Z like the path (primary + duplicate strip). */
function setupScrollPair(object) {
  if (!object) return null;

  const duplicate = object.clone(true);
  duplicate.name = `${object.name}_Duplicate`;
  object.parent?.add(duplicate);
  object.position.z = PATH_SCROLL.primary.from;
  duplicate.position.z = PATH_SCROLL.duplicate.from;
  return { primary: object, duplicate };
}

/** Endless scroll for Path (same speed, same segment length). */
function setupWorldScroll(root) {
  const targets = [];

  const path = findPathObject(root);
  const pathPair = setupScrollPair(path);
  if (pathPair) targets.push(pathPair);
  else console.warn('Path object not found');

  return targets;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildTicketSpawnSchedule(gameStart) {
  const order = shuffle(Array.from({ length: TICKET_COUNT }, (_, i) => i));
  return order.map((index, i) => ({
    index,
    time: gameStart + i * TICKET_INTERVAL,
    spawned: false,
    caught: false,
  }));
}

function clearTicketInstances() {
  for (const { obj } of ticketInstances) {
    ticketParent?.remove(obj);
    obj.material?.dispose?.();
  }
  ticketInstances.length = 0;
}

function loadTicketTextures() {
  const load = (n) =>
    new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader();
      loader.load(
        new URL(`ticket${n}.png`, TICKET_ASSETS_URL).href,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          resolve(texture);
        },
        undefined,
        reject,
      );
    });
  return Promise.all(
    Array.from({ length: TICKET_COUNT }, (_, i) => load(i + 1)),
  ).then((textures) => {
    ticketTextures = textures;
  });
}

function ticketSpriteScale(texture) {
  const image = texture.image;
  const h = TICKET_SPRITE_HEIGHT;
  if (!image?.width || !image?.height) return new THREE.Vector3(h, h, 1);
  const aspect = image.width / image.height;
  return new THREE.Vector3(h * aspect, h, 1);
}

function spawnTicket(textureIndex, spawnTime) {
  const texture = ticketTextures[textureIndex];
  if (!texture || !ticketParent) return false;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  const laneX = LOGO_LANES[Math.floor(Math.random() * LOGO_LANES.length)];
  sprite.position.set(laneX, 3, OBSTACLE_Z_START);
  sprite.scale.copy(ticketSpriteScale(texture));
  ticketParent.add(sprite);
  ticketInstances.push({ obj: sprite, spawn: spawnTime, passed: false, index: textureIndex });
  return true;
}

function updateTickets(elapsedSeconds) {
  if (!gameRunning || !ticketParent) return;

  for (const entry of ticketSpawnSchedule) {
    if (entry.spawned || entry.caught || elapsedSeconds < entry.time) continue;
    spawnTicket(entry.index, entry.time);
    entry.spawned = true;
  }

  const boyX = characterRoot?.position.x ?? 0;

  for (let i = ticketInstances.length - 1; i >= 0; i--) {
    const inst = ticketInstances[i];
    const prevZ = inst.obj.position.z;
    const nextZ = OBSTACLE_Z_START + (elapsedSeconds - inst.spawn) * LOGO_SPEED;
    inst.obj.position.z = nextZ;

    if (!inst.passed && prevZ < boyZ && nextZ >= boyZ) {
      inst.passed = true;
      if (Math.abs(inst.obj.position.x - boyX) < LOGO_HIT_RADIUS) {
        const entry = ticketSpawnSchedule.find((t) => t.index === inst.index);
        if (entry) entry.caught = true;
        ticketParent.remove(inst.obj);
        inst.obj.material?.dispose?.();
        ticketInstances.splice(i, 1);
        score += 100;
        updateHud();
        continue;
      }
    }

    if (nextZ >= OBSTACLE_Z_END) {
      ticketParent.remove(inst.obj);
      inst.obj.material?.dispose?.();
      ticketInstances.splice(i, 1);
    }
  }
}

function refreshLastLogoSpawnTime() {
  const travelToZero = (0 - logoZStart) / LOGO_SPEED;
  lastLogoSpawnTime = logoAnimOffsetAtGo + GAME_DURATION - travelToZero;
}

function isSpawnBlocked(spawnTime) {
  if (ticketSpawnSchedule.some((t) => Math.abs(t.time - spawnTime) < SPAWN_BLOCK_GAP)) {
    return true;
  }
  if (bonusSpawnSchedule.some((b) => Math.abs(b.time - spawnTime) < SPAWN_BLOCK_GAP)) {
    return true;
  }
  return false;
}

function buildBonusSpawnSchedule(gameStart) {
  const offsets = [];
  for (let i = 0; i < TICKET_COUNT - 1 && offsets.length < BONUS_COUNT; i++) {
    offsets.push((i * TICKET_INTERVAL + (i + 1) * TICKET_INTERVAL) / 2);
  }
  const types = Array.from({ length: BONUS_COUNT }, () =>
    Math.random() < 0.5 ? 'coke' : 'popcorn',
  );
  return offsets.map((offset, i) => ({
    type: types[i],
    time: gameStart + offset,
    spawned: false,
  }));
}

function clearBonusInstances() {
  for (const { obj } of bonusInstances) {
    bonusParent?.remove(obj);
    obj.material?.dispose?.();
  }
  bonusInstances.length = 0;
}

function loadBonusTextures() {
  const load = (file) =>
    new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader();
      loader.load(
        new URL(file, BONUS_ASSETS_URL).href,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          resolve(texture);
        },
        undefined,
        reject,
      );
    });
  return Promise.all([load('coke.webp'), load('popcorn.webp')]).then(([coke, popcorn]) => {
    cokeTexture = coke;
    popcornTexture = popcorn;
  });
}

function bonusSpriteScale(texture) {
  const image = texture.image;
  const h = BONUS_SPRITE_HEIGHT;
  if (!image?.width || !image?.height) return new THREE.Vector3(h, h, 1);
  const aspect = image.width / image.height;
  return new THREE.Vector3(h * aspect, h, 1);
}

function spawnBonus(type, spawnTime) {
  const texture = type === 'coke' ? cokeTexture : popcornTexture;
  if (!texture || !bonusParent) return false;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  const laneX = LOGO_LANES[Math.floor(Math.random() * LOGO_LANES.length)];
  sprite.position.set(laneX, 3, OBSTACLE_Z_START);
  sprite.scale.copy(bonusSpriteScale(texture));
  bonusParent.add(sprite);
  bonusInstances.push({ obj: sprite, spawn: spawnTime, passed: false });
  return true;
}

function updateBonuses(elapsedSeconds) {
  if (!gameRunning || !bonusParent) return;

  for (const entry of bonusSpawnSchedule) {
    if (entry.spawned || elapsedSeconds < entry.time) continue;
    spawnBonus(entry.type, entry.time);
    entry.spawned = true;
  }

  const boyX = characterRoot?.position.x ?? 0;

  for (let i = bonusInstances.length - 1; i >= 0; i--) {
    const inst = bonusInstances[i];
    const prevZ = inst.obj.position.z;
    const nextZ = OBSTACLE_Z_START + (elapsedSeconds - inst.spawn) * LOGO_SPEED;
    inst.obj.position.z = nextZ;

    if (!inst.passed && prevZ < boyZ && nextZ >= boyZ) {
      inst.passed = true;
      if (Math.abs(inst.obj.position.x - boyX) < LOGO_HIT_RADIUS) {
        endGame();
        return;
      }
    }

    if (nextZ >= OBSTACLE_Z_END) {
      bonusParent.remove(inst.obj);
      inst.obj.material?.dispose?.();
      bonusInstances.splice(i, 1);
    }
  }
}

function startLogosAndTicketsAtGo() {
  for (const { obj } of logoInstances) logoParent?.remove(obj);
  logoInstances.length = 0;
  logoFinalSpawned = false;
  nextLogoSpawnTime = logoAnimOffsetAtGo;
  refreshLastLogoSpawnTime();
  clearBonusInstances();
  bonusSpawnSchedule = buildBonusSpawnSchedule(logoAnimOffsetAtGo);
  clearTicketInstances();
  ticketSpawnSchedule = buildTicketSpawnSchedule(logoAnimOffsetAtGo);
}

function refreshLastCartSpawnTime() {
  const cartT = clock.getElapsedTime() - cartSceneStartTime;
  lastCartSpawnTime = cartT + GAME_DURATION;
}

function seedCartWarmup() {
  if (!cartTemplate || !cartParent) return;
  for (let t = -CART_SPAWN_WARMUP; t < 0; t += CART_SPAWN_GAP) {
    spawnCart(t);
  }
  nextCartSpawnTime = 0;
  updateCarts(0);
}

function spawnLogo(spawnTime, force = false) {
  if (!force && isSpawnBlocked(spawnTime)) return false;
  const inst = logoTemplate.clone(true);
  inst.visible = true;
  const laneX = LOGO_LANES[Math.floor(Math.random() * LOGO_LANES.length)];
  inst.position.set(laneX, 3, logoZStart);
  inst.scale.setScalar(0.3);
  logoParent.add(inst);
  logoInstances.push({ obj: inst, spawn: spawnTime });
  return true;
}

function setupLogoSpawner(root) {
  for (const { obj } of logoInstances) obj.parent?.remove(obj);
  logoInstances.length = 0;
  nextLogoSpawnTime = Infinity;
  logoFinalSpawned = false;
  lastLogoSpawnTime = Infinity;

  const logo = root.getObjectByName('logo') ?? root.getObjectByName('Logo');
  if (!logo) {
    logoTemplate = null;
    logoParent = null;
    console.warn('No "logo" object in scene.glb');
    return;
  }
  logoZStart = OBSTACLE_Z_START;
  logoZEnd = OBSTACLE_Z_END;

  logoTemplate = logo;
  logoParent = logo.parent;
  logo.visible = false;
}

function setupCartSpawner(root) {
  for (const { obj } of cartInstances) obj.parent?.remove(obj);
  cartInstances.length = 0;
  lastCartSpawnTime = Infinity;

  const carts = findCartsObject(root);
  if (!carts) {
    cartTemplate = null;
    cartParent = null;
    console.warn('No "carts" object in scene.glb');
    return;
  }
  logoZStart = OBSTACLE_Z_START;
  logoZEnd = OBSTACLE_Z_END;

  cartTemplate = carts;
  cartParent = carts.parent;
  carts.visible = false;
}

function spawnCart(spawnTime) {
  const inst = cartTemplate.clone(true);
  inst.visible = true;
  inst.position.set(0, cartTemplate.position.y, OBSTACLE_Z_START);
  cartParent.add(inst);
  cartInstances.push({ obj: inst, spawn: spawnTime });
}

function updateCarts(elapsedSeconds) {
  if (!cartTemplate || !cartParent) return;

  while (elapsedSeconds >= nextCartSpawnTime && nextCartSpawnTime <= lastCartSpawnTime) {
    spawnCart(nextCartSpawnTime);
    nextCartSpawnTime += CART_SPAWN_GAP;
  }

  for (let i = cartInstances.length - 1; i >= 0; i--) {
    const inst = cartInstances[i];
    const nextZ = OBSTACLE_Z_START + (elapsedSeconds - inst.spawn) * LOGO_SPEED;
    inst.obj.position.z = nextZ;
    if (nextZ >= OBSTACLE_Z_END) {
      cartParent.remove(inst.obj);
      cartInstances.splice(i, 1);
    }
  }
}

function updateLogos(elapsedSeconds) {
  if (!gameRunning || !logoTemplate || !logoParent) return;

  while (elapsedSeconds >= nextLogoSpawnTime && nextLogoSpawnTime <= lastLogoSpawnTime) {
    if (!isSpawnBlocked(nextLogoSpawnTime)) spawnLogo(nextLogoSpawnTime);
    nextLogoSpawnTime += LOGO_SPAWN_GAP;
  }

  if (!logoFinalSpawned && elapsedSeconds >= lastLogoSpawnTime) {
    if (!isSpawnBlocked(lastLogoSpawnTime)) spawnLogo(lastLogoSpawnTime, true);
    logoFinalSpawned = true;
  }

  const boyX = characterRoot?.position.x ?? 0;

  for (let i = logoInstances.length - 1; i >= 0; i--) {
    const inst = logoInstances[i];
    const prevZ = inst.obj.position.z;
    const nextZ = logoZStart + (elapsedSeconds - inst.spawn) * LOGO_SPEED;
    inst.obj.position.z = nextZ;

    if (!inst.passed && prevZ < boyZ && nextZ >= boyZ) {
      inst.passed = true;
      if (Math.abs(inst.obj.position.x - boyX) < LOGO_HIT_RADIUS) {
        logoParent.remove(inst.obj);
        logoInstances.splice(i, 1);
        score += LOGO_SCORE;
        updateHud();
        continue;
      }
    }

    if (nextZ >= logoZEnd) {
      logoParent.remove(inst.obj);
      logoInstances.splice(i, 1);
    }
  }
}

function updateWorldScroll(elapsedSeconds) {
  if (!scrollTargets.length) return;

  const progress =
    (elapsedSeconds % PATH_SCROLL.durationSeconds) / PATH_SCROLL.durationSeconds;

  for (const { primary, duplicate } of scrollTargets) {
    lerpZ(primary, PATH_SCROLL.primary.from, PATH_SCROLL.primary.to, progress);
    lerpZ(duplicate, PATH_SCROLL.duplicate.from, PATH_SCROLL.duplicate.to, progress);
  }
}

function resize() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width === 0 || height === 0) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  composer.setSize(width, height);
  bloom.resolution.set(width, height);
}

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  if (cartTemplate) {
    updateCarts(clock.getElapsedTime() - cartSceneStartTime);
  }
  if (animationRunning) {
    const animT = clock.getElapsedTime() - animationStartTime;
    animationMixer?.update(delta);
    updateWorldScroll(animT);
    updateLogos(animT);
    updateBonuses(animT);
    updateTickets(animT);
  }
  if (gameRunning) {
    const t = clock.getElapsedTime() - gameStartTime;
    const remaining = Math.max(0, GAME_DURATION - t);
    if (timerEl) timerEl.textContent = String(Math.ceil(remaining));
    if (remaining <= 0) endGame();
  }
  composer.render();
}

async function persistScore() {
  const player = getPlayer();
  if (!player?.mobile || !firebaseReady) return;
  if (!player.playerHash) {
    player.playerHash = await playerHashFor(player.mobile);
    savePlayer(player);
  }
  try {
    const ref = doc(db, 'scores', player.mobile);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const payload = {
        name: player.name ?? '',
        city: player.city ?? '',
        playerHash: player.playerHash,
        score: Math.floor(score),
        timestamp: serverTimestamp(),
      };
      if (!snap.exists() || (snap.data().score ?? 0) < score) {
        tx.set(ref, payload);
      }
    });
  } catch (error) {
    console.error('Failed to save score', error);
  }
}

function endGame() {
  animationRunning = false;
  gameRunning = false;
  dragEnabled = false;
  clearBonusInstances();
  bonusSpawnSchedule = [];
  const ticketsCollected = ticketSpawnSchedule.filter((t) => t.caught).length;
  clearTicketInstances();
  ticketSpawnSchedule = [];
  setHudVisible(false);
  stopCameraFeed(cameraVideo);
  sessionStorage.setItem('pvr-runner-score', String(score));
  sessionStorage.setItem('pvr-runner-tickets', String(ticketsCollected));
  sessionStorage.setItem('pvr-runner-tickets-total', String(TICKET_COUNT));
  const resultScreen = ticketsCollected >= TICKET_COUNT ? 'win' : 'lose';
  void persistScore().finally(() => {
    void import('../lib/screens.js').then(({ goTo }) => goTo(resultScreen));
  });
}

function onPointerDown(event) {
  if (!dragEnabled || !characterRoot) return;
  dragActive = true;
  dragLastX = event.clientX;
  canvas.setPointerCapture?.(event.pointerId);
}

function onPointerMove(event) {
  if (!dragActive || !characterRoot) return;
  const dx = event.clientX - dragLastX;
  dragLastX = event.clientX;
  const next = characterRoot.position.x + dx * DRAG_SENSITIVITY;
  characterRoot.position.x = THREE.MathUtils.clamp(
    next,
    characterBaseX - CHARACTER_X_LIMIT,
    characterBaseX + CHARACTER_X_LIMIT,
  );
}

function onPointerEnd(event) {
  if (!dragActive) return;
  dragActive = false;
  canvas.releasePointerCapture?.(event.pointerId);
}

async function runCountdown() {
  const startAnimation = () => {
    animationStartTime = clock.getElapsedTime();
    animationRunning = true;
  };
  const startPlay = () => {
    gameStartTime = clock.getElapsedTime();
    logoAnimOffsetAtGo = gameStartTime - animationStartTime;
    startLogosAndTicketsAtGo();
    refreshLastCartSpawnTime();
    gameRunning = true;
    dragEnabled = true;
    score = 0;
    if (timerEl) timerEl.textContent = String(GAME_DURATION);
    updateHud();
    setHudVisible(true);
  };

  if (!countdownEl) {
    startAnimation();
    startPlay();
    return;
  }

  countdownEl.hidden = false;
  startAnimation();

  for (const label of ['3', '2', '1']) {
    countdownEl.classList.remove('is-pop');
    void countdownEl.offsetWidth;
    countdownEl.textContent = label;
    countdownEl.classList.add('is-pop');
    await new Promise((r) => setTimeout(r, 1000));
  }

  countdownEl.classList.remove('is-pop');
  void countdownEl.offsetWidth;
  countdownEl.textContent = 'GO';
  countdownEl.classList.add('is-pop');
  startPlay();
  await new Promise((r) => setTimeout(r, 1000));

  countdownEl.hidden = true;
  countdownEl.classList.remove('is-pop');
}

const loader = new GLTFLoader();
setLoadStatus('Loading scene…');

void startCameraFeed(cameraVideo, loadStatus).then((stream) => {
  if (!stream) {
    setLoadStatus('Allow camera access for live background.', true);
  }
});

bonusParent = new THREE.Group();
bonusParent.name = 'bonusSprites';
scene.add(bonusParent);
ticketParent = new THREE.Group();
ticketParent.name = 'ticketSprites';
scene.add(ticketParent);
void loadBonusTextures().catch((err) => console.warn('Bonus textures failed to load', err));
void loadTicketTextures().catch((err) => console.warn('Ticket textures failed to load', err));

loader.load(
  SCENE_GLB_URL.href,
  (gltf) => {
    animationMixer?.stopAllAction();
    animationMixer = null;

    if (loadedRoot) {
      scene.remove(loadedRoot);
      scene.environment = null;
      loadedRoot.traverse((child) => {
        if (child.isMesh) {
          child.geometry?.dispose();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => m.dispose?.());
        }
      });
    }

    loadedRoot = gltf.scene;
    scene.add(loadedRoot);

    if (areaLight) {
      scene.remove(areaLight);
      areaLight = null;
    }
    areaLight = setupAreaLightFromGltf(loadedRoot, scene, {
      intensity: AREA_LIGHT_INTENSITY,
    });

    fixPathHdriMaterials(loadedRoot);
    prepareCharacterMeshes(loadedRoot);
    animationMixer = setupArmatureAnimation(gltf, loadedRoot);
    characterRoot = findCharacterRoot(loadedRoot);
    characterBaseX = characterRoot?.position.x ?? 0;
    boyZ = characterRoot?.position.z ?? 0;

    scrollTargets = setupWorldScroll(loadedRoot);
    setupLogoSpawner(loadedRoot);
    setupCartSpawner(loadedRoot);
    cartSceneStartTime = clock.getElapsedTime();
    seedCartWarmup();
    applyBulbMaterials(loadedRoot);
    applyOccluderMaterials(loadedRoot);

    resize();

    const exportedCamera = findExportedCamera(loadedRoot, gltf);
    if (exportedCamera) {
      syncGameCameraFromExported(exportedCamera);
      setLoadStatus('');
      void runCountdown();
    } else {
      setLoadStatus(
        'Camera missing from scene.glb — re-export with Include → Cameras.',
        true,
      );
    }
  },
  undefined,
  (error) => {
    console.error('Failed to load scene.glb', error);
    setLoadStatus('Could not load 3D scene. Check the console.', true);
  },
);

resize();
window.addEventListener('resize', resize);
window.addEventListener('pagehide', () => stopCameraFeed(cameraVideo));
canvas.addEventListener('pointerdown', onPointerDown);
canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerup', onPointerEnd);
canvas.addEventListener('pointercancel', onPointerEnd);
animate();
