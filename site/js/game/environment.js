/** Path meshes use the hf_* panorama as albedo in the GLB — swap to wood for gameplay. */
export function isHdriMaterial(material) {
  return Boolean(material?.name?.startsWith('hf_'));
}

export function fixPathHdriMaterials(root) {
  let woodMaterial = null;
  root.traverse((child) => {
    if (!child.isMesh || woodMaterial) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (material?.name === 'bulb_wood') woodMaterial = material;
    }
  });

  root.traverse((child) => {
    if (!child.isMesh || !child.name?.startsWith('path.')) return;
    const isArray = Array.isArray(child.material);
    const materials = isArray ? [...child.material] : [child.material];
    for (let i = 0; i < materials.length; i++) {
      if (!isHdriMaterial(materials[i])) continue;
      if (woodMaterial) {
        materials[i] = woodMaterial;
      } else {
        materials[i].map = null;
        materials[i].color.set(0x4a4036);
      }
    }
    child.material = isArray ? materials : materials[0];
  });
}
