import * as THREE from 'three';

export type ToolTierName = 'wood' | 'stone' | 'iron' | 'gold' | 'diamond';

interface TierPalette {
  bladeMain: number;
  bladeEdge: number;
  bladeDark: number;
  backing: number;
  metalness: number;
  roughness: number;
  emissive?: number;
  emissiveIntensity?: number;
}

const TIER_PALETTES: Record<ToolTierName, TierPalette> = {
  wood: {
    bladeMain: 0x9b6b3a,
    bladeEdge: 0xbe8d55,
    bladeDark: 0x6e4722,
    backing: 0x4b3119,
    metalness: 0.05,
    roughness: 0.85,
  },
  stone: {
    bladeMain: 0x878c94,
    bladeEdge: 0xb5bac2,
    bladeDark: 0x5c6066,
    backing: 0x3b3e42,
    metalness: 0.12,
    roughness: 0.76,
  },
  iron: {
    bladeMain: 0xcbd5e1,
    bladeEdge: 0xf1f5f9,
    bladeDark: 0x7c8796,
    backing: 0x3f4754,
    metalness: 0.78,
    roughness: 0.3,
  },
  gold: {
    bladeMain: 0xf0b429,
    bladeEdge: 0xffe478,
    bladeDark: 0xb0760c,
    backing: 0x5c3c08,
    metalness: 0.88,
    roughness: 0.22,
    emissive: 0x704800,
    emissiveIntensity: 0.18,
  },
  diamond: {
    bladeMain: 0x26c6da,
    bladeEdge: 0x8ef7ff,
    bladeDark: 0x0e7490,
    backing: 0x16242c,
    metalness: 0.62,
    roughness: 0.18,
    emissive: 0x0891b2,
    emissiveIntensity: 0.34,
  },
};

function mat(color: number, roughness = 0.8, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

function addPart(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildSegmentedHandle(parent: THREE.Group, length = 0.56, startY = -0.22): void {
  const woodDark = mat(0x4b311d, 0.88);
  const woodMid = mat(0x69452a, 0.84);
  const gripMat = mat(0x2d1f15, 0.94);
  const pommelMat = mat(0x2a2f36, 0.4, 0.72);

  // Pommel cap
  addPart(parent, 0.068, 0.042, 0.068, 0, startY - 0.02, 0, pommelMat);

  // Leather-wrapped grip segments
  for (let i = 0; i < 3; i++) {
    const gy = startY + 0.032 + i * 0.044;
    addPart(parent, 0.058, 0.038, 0.058, 0, gy, 0, i % 2 === 0 ? gripMat : woodDark);
  }

  // Alternating wooden shaft segments for crisp handcrafted silhouette
  const remain = length - 0.14;
  const segs = 5;
  const segH = remain / segs;
  for (let i = 0; i < segs; i++) {
    const sy = startY + 0.15 + i * segH + segH * 0.5;
    addPart(parent, 0.048, segH - 0.004, 0.048, 0, sy, 0, i % 2 === 0 ? woodMid : woodDark);
  }
}

export function buildVoxelAxe(tier: ToolTierName): THREE.Group {
  const g = new THREE.Group();
  const p = TIER_PALETTES[tier];

  const mMain = mat(p.bladeMain, p.roughness, p.metalness, p.emissive ?? 0, p.emissiveIntensity ?? 0);
  const mEdge = mat(p.bladeEdge, Math.max(0.1, p.roughness - 0.08), Math.min(1, p.metalness + 0.12), p.emissive ?? 0, (p.emissiveIntensity ?? 0) * 1.25);
  const mDark = mat(p.bladeDark, p.roughness + 0.06, p.metalness * 0.9);
  const mBack = mat(p.backing, 0.38, 0.8);

  // Long dark segmented wooden handle
  buildSegmentedHandle(g, 0.62, -0.24);

  // Heavy dark-metallic socket collar wrapping top of shaft
  addPart(g, 0.072, 0.14, 0.072, 0, 0.31, 0, mBack);
  // Top shaft nub peeking through axe head
  addPart(g, 0.052, 0.045, 0.052, 0, 0.395, 0, mat(0x5a3b23, 0.86));
  // Rear hammer poll / counterweight
  addPart(g, 0.055, 0.088, 0.062, -0.056, 0.31, 0, mBack);
  addPart(g, 0.025, 0.066, 0.056, -0.09, 0.31, 0, mDark);

  // Distinctive wide curved multi-layered voxel blade (+X forward)
  // Inner blade cheek (thick backing)
  addPart(g, 0.08, 0.165, 0.056, 0.065, 0.31, 0, mDark);
  // Mid body — taller & slightly thinner
  addPart(g, 0.095, 0.235, 0.042, 0.135, 0.3, 0, mMain);
  // Outer bevel flare — wide cutting sweep!
  addPart(g, 0.07, 0.295, 0.028, 0.195, 0.292, 0, mMain);
  // Pixelated top & bottom beard spikes
  addPart(g, 0.055, 0.045, 0.028, 0.165, 0.435, 0, mDark);
  addPart(g, 0.055, 0.065, 0.028, 0.165, 0.155, 0, mDark);
  // Razor-bright cutting edge strip
  addPart(g, 0.036, 0.275, 0.016, 0.232, 0.292, 0, mEdge);
  addPart(g, 0.024, 0.04, 0.016, 0.215, 0.44, 0, mEdge);
  addPart(g, 0.024, 0.045, 0.016, 0.215, 0.145, 0, mEdge);

  // Pixel accent rivets / specular inlays on diamond/iron/gold cheeks
  addPart(g, 0.028, 0.028, 0.062, 0.065, 0.34, 0, mEdge);
  addPart(g, 0.028, 0.028, 0.05, 0.135, 0.24, 0, mEdge);

  return g;
}

export function buildVoxelPickaxe(tier: ToolTierName): THREE.Group {
  const g = new THREE.Group();
  const p = TIER_PALETTES[tier];

  const mMain = mat(p.bladeMain, p.roughness, p.metalness, p.emissive ?? 0, p.emissiveIntensity ?? 0);
  const mEdge = mat(p.bladeEdge, Math.max(0.1, p.roughness - 0.08), Math.min(1, p.metalness + 0.12), p.emissive ?? 0, (p.emissiveIntensity ?? 0) * 1.2);
  const mDark = mat(p.bladeDark, p.roughness + 0.06, p.metalness * 0.9);
  const mBack = mat(p.backing, 0.4, 0.78);

  buildSegmentedHandle(g, 0.6, -0.24);
  addPart(g, 0.072, 0.095, 0.072, 0, 0.32, 0, mBack);

  // Twin arched pointed pickaxe arms (-X and +X)
  for (const s of [-1, 1]) {
    addPart(g, 0.1, 0.072, 0.05, s * 0.082, 0.325, 0, mMain);
    addPart(g, 0.095, 0.06, 0.04, s * 0.165, 0.305, 0, mDark);
    addPart(g, 0.085, 0.048, 0.03, s * 0.235, 0.268, 0, mMain);
    addPart(g, 0.07, 0.034, 0.02, s * 0.292, 0.225, 0, mEdge);
  }
  return g;
}

export function buildVoxelSword(tier: ToolTierName): THREE.Group {
  const g = new THREE.Group();
  const p = TIER_PALETTES[tier];

  const mMain = mat(p.bladeMain, p.roughness, p.metalness, p.emissive ?? 0, p.emissiveIntensity ?? 0);
  const mEdge = mat(p.bladeEdge, Math.max(0.08, p.roughness - 0.1), Math.min(1, p.metalness + 0.15), p.emissive ?? 0, (p.emissiveIntensity ?? 0) * 1.25);
  const mDark = mat(p.bladeDark, p.roughness + 0.05, p.metalness * 0.9);
  const mGuard = mat(tier === 'diamond' ? 0x16242c : 0x453421, 0.34, 0.82);

  // Compact leather handle + pommel
  addPart(g, 0.072, 0.048, 0.06, 0, -0.22, 0, mGuard);
  addPart(g, 0.048, 0.16, 0.044, 0, -0.12, 0, mat(0x3a2518, 0.9));

  // Wide crossguard
  addPart(g, 0.25, 0.048, 0.068, 0, -0.02, 0, mGuard);
  addPart(g, 0.04, 0.064, 0.056, -0.125, -0.015, 0, mDark);
  addPart(g, 0.04, 0.064, 0.056, 0.125, -0.015, 0, mDark);

  // Long tapered beveled blade with fuller groove
  addPart(g, 0.092, 0.42, 0.026, 0, 0.21, 0, mMain);
  addPart(g, 0.028, 0.36, 0.032, 0, 0.2, 0, mDark); // central fuller
  addPart(g, 0.018, 0.41, 0.014, -0.048, 0.205, 0, mEdge);
  addPart(g, 0.018, 0.41, 0.014, 0.048, 0.205, 0, mEdge);
  // Tapered tip
  addPart(g, 0.064, 0.065, 0.02, 0, 0.445, 0, mMain);
  addPart(g, 0.036, 0.055, 0.014, 0, 0.495, 0, mEdge);

  return g;
}

export function buildToolMesh(toolType: 'axe' | 'pickaxe' | 'sword', tierNum: number): THREE.Group {
  const tier: ToolTierName =
    tierNum >= 4 ? 'diamond' : tierNum === 3 ? 'iron' : tierNum === 2 ? 'stone' : 'wood';
  if (toolType === 'axe') return buildVoxelAxe(tier);
  if (toolType === 'pickaxe') return buildVoxelPickaxe(tier);
  return buildVoxelSword(tier);
}
