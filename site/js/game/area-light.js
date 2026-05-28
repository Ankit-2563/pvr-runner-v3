import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

let uniformsReady = false;

function ensureRectAreaSupport() {
  if (uniformsReady) return;
  RectAreaLightUniformsLib.init();
  uniformsReady = true;
}

/**
 * Blender "Area" empty → Three.js RectAreaLight (same position, rotation, size).
 * glTF does not export area lights unless KHR_lights_punctual is enabled.
 */
export function setupAreaLightFromGltf(root, scene, options = {}) {
  ensureRectAreaSupport();

  const {
    intensity = 4,
    color = 0xfff2e0,
    nodeName = 'Area',
  } = options;

  const areaNode = root.getObjectByName(nodeName);
  if (!areaNode) {
    console.warn(`No "${nodeName}" object in scene.glb for area light.`);
    return null;
  }

  areaNode.updateWorldMatrix(true, false);

  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  areaNode.matrixWorld.decompose(position, quaternion, scale);

  const width = Math.max(Math.abs(scale.x), 0.01);
  const height = Math.max(Math.abs(scale.y), 0.01);

  const light = new THREE.RectAreaLight(color, intensity, width, height);
  light.position.copy(position);
  light.quaternion.copy(quaternion);

  scene.add(light);
  areaNode.visible = false;

  return light;
}
