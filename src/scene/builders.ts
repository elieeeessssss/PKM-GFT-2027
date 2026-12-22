import * as THREE from 'three';
import type { ModuleId } from '../data/archShieldData';
import {
  groundHeightAt,
  HELIPAD_POS,
  SHALLOW_HUB_POS,
  VAULT_CENTER,
} from './terrain';
import type { ProceduralTextureSet } from './textures';

export interface InteractiveTarget {
  moduleId: ModuleId;
  root: THREE.Group;
  collider: THREE.Mesh;
  labelAnchor: THREE.Vector3;
  emissiveMaterials: THREE.MeshStandardMaterial[];
}

export interface BuiltArchitecture {
  shallowGroup: THREE.Group;
  helipadGroup: THREE.Group;
  vaultGroup: THREE.Group;
  interactiveTargets: InteractiveTarget[];
  update: (
    elapsed: number,
    delta: number,
    lockdownFactor: number,
    recoveryFactor: number,
    explodeFactor: number,
    isOverCapacity: boolean,
    showAirTransfer: boolean,
    selectedModule: ModuleId | null,
    hoveredModule: ModuleId | null,
  ) => void;
  getPatrolAuvPosition: () => THREE.Vector3;
  getMicroRovPosition: () => THREE.Vector3;
  dispose: () => void;
}

interface ExplodableShell {
  mesh: THREE.Object3D;
  baseY: number;
  liftY: number;
}

function registerTarget(
  list: InteractiveTarget[],
  moduleId: ModuleId,
  root: THREE.Group,
  colliderSize: [number, number, number],
  colliderOffset: [number, number, number],
  labelLocalOffset: [number, number, number],
  emissiveMaterials: THREE.MeshStandardMaterial[],
  disposables: Array<{ dispose: () => void }>,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(colliderSize[0], colliderSize[1], colliderSize[2]);
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const collider = new THREE.Mesh(geo, mat);
  collider.position.set(colliderOffset[0], colliderOffset[1], colliderOffset[2]);
  collider.userData.moduleId = moduleId;
  collider.layers.set(1);
  root.add(collider);
  disposables.push(geo, mat);

  list.push({
    moduleId,
    root,
    collider,
    labelAnchor: new THREE.Vector3(labelLocalOffset[0], labelLocalOffset[1], labelLocalOffset[2]),
    emissiveMaterials,
  });
  return collider;
}

function createContactShadow(
  radiusX: number,
  radiusZ: number,
  yOffset: number,
  texture: THREE.CanvasTexture,
  disposables: Array<{ dispose: () => void }>,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = yOffset;
  disposables.push(geo, mat);
  return mesh;
}

function createLegToGround(
  worldX: number,
  worldZ: number,
  topLocalY: number,
  parentOriginY: number,
  radius: number,
  material: THREE.Material,
  padMaterial: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const groundY = groundHeightAt(worldX, worldZ);
  const bottomLocalY = groundY - parentOriginY;
  const height = Math.max(0.4, topLocalY - bottomLocalY);

  const legGeo = new THREE.CylinderGeometry(radius, radius * 1.15, height, 10);
  const leg = new THREE.Mesh(legGeo, material);
  leg.position.y = bottomLocalY + height * 0.5;
  leg.castShadow = true;
  leg.receiveShadow = true;
  g.add(leg);

  const padGeo = new THREE.CylinderGeometry(radius * 2.1, radius * 2.6, 0.28, 12);
  const pad = new THREE.Mesh(padGeo, padMaterial);
  pad.position.y = bottomLocalY + 0.14;
  pad.receiveShadow = true;
  g.add(pad);

  disposables.push(legGeo, padGeo);
  return g;
}

/**
 * Builds a split-shell hemispherical-end cylinder pressure hull along local X:
 * - lowerGroup stays grounded
 * - upperGroup lifts smoothly during Exploded / Cutaway inspection to expose rich interior subsystems
 */
function buildSplitHemisphericalHull(
  radius: number,
  cylinderLength: number,
  hullMat: THREE.Material,
  ribMat: THREE.Material,
  sealMat: THREE.Material,
  accentStripMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): { lower: THREE.Group; upper: THREE.Group } {
  const lower = new THREE.Group();
  const upper = new THREE.Group();

  // Outer shell half-cylinders (thetaLength = PI) so interiors are genuinely visible when lifted
  const lowerCylGeo = new THREE.CylinderGeometry(radius, radius, cylinderLength, 24, 1, false, Math.PI, Math.PI);
  lowerCylGeo.rotateZ(Math.PI / 2);
  lowerCylGeo.rotateX(Math.PI / 2);
  const lowerCyl = new THREE.Mesh(lowerCylGeo, hullMat);
  lowerCyl.material = hullMat;
  lowerCyl.castShadow = true;
  lowerCyl.receiveShadow = true;
  lower.add(lowerCyl);

  const upperCylGeo = new THREE.CylinderGeometry(radius, radius, cylinderLength, 24, 1, false, 0, Math.PI);
  upperCylGeo.rotateZ(Math.PI / 2);
  upperCylGeo.rotateX(Math.PI / 2);
  const upperCyl = new THREE.Mesh(upperCylGeo, hullMat);
  upperCyl.castShadow = true;
  upperCyl.receiveShadow = true;
  upper.add(upperCyl);

  // Hemispherical end caps stay on lower frame for crisp silhouette anchoring
  const capGeo = new THREE.SphereGeometry(radius, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const capPos = new THREE.Mesh(capGeo, hullMat);
  capPos.rotation.z = -Math.PI / 2;
  capPos.position.x = cylinderLength * 0.5;
  capPos.castShadow = true;
  lower.add(capPos);

  const capNeg = new THREE.Mesh(capGeo, hullMat);
  capNeg.rotation.z = Math.PI / 2;
  capNeg.position.x = -cylinderLength * 0.5;
  capNeg.castShadow = true;
  lower.add(capNeg);

  // Heavy hatch/seal flange rings at hemisphere joints
  const sealGeo = new THREE.TorusGeometry(radius + 0.13, 0.13, 12, 32);
  sealGeo.rotateY(Math.PI / 2);
  [-cylinderLength * 0.5, cylinderLength * 0.5].forEach((sx) => {
    const seal = new THREE.Mesh(sealGeo, sealMat);
    seal.position.x = sx;
    seal.castShadow = true;
    lower.add(seal);
  });

  // Upper circumferential stiffener ribs lift together with the cutaway shell
  const ribGeo = new THREE.TorusGeometry(radius + 0.09, 0.09, 10, 24, Math.PI);
  ribGeo.rotateY(Math.PI / 2);
  ribGeo.rotateX(Math.PI / 2);
  [-cylinderLength * 0.34, 0, cylinderLength * 0.34].forEach((rx) => {
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.x = rx;
    rib.castShadow = true;
    upper.add(rib);
  });

  // Futuristic glowing diagnostic spine strip atop upper hull
  const stripGeo = new THREE.BoxGeometry(cylinderLength * 0.78, 0.1, 0.24);
  const strip = new THREE.Mesh(stripGeo, accentStripMat);
  strip.position.y = radius + 0.12;
  upper.add(strip);

  // Interior floor deck plate inside lower half
  const floorGeo = new THREE.BoxGeometry(cylinderLength - 0.18, 0.14, radius * 1.82);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x1e2c3c,
    metalness: 0.65,
    roughness: 0.42,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.35;
  lower.add(floor);

  disposables.push(lowerCylGeo, upperCylGeo, capGeo, sealGeo, ribGeo, stripGeo, floorGeo, floorMat);
  return { lower, upper };
}

function buildMiniAuv(
  bodyMat: THREE.Material,
  darkMat: THREE.Material,
  lightMat: THREE.MeshStandardMaterial,
  wakeMat: THREE.MeshBasicMaterial,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const auv = new THREE.Group();
  const hullGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.65, 16);
  hullGeo.rotateZ(Math.PI / 2);
  auv.add(new THREE.Mesh(hullGeo, bodyMat));

  const noseGeo = new THREE.SphereGeometry(0.28, 14, 10);
  const nose = new THREE.Mesh(noseGeo, darkMat);
  nose.scale.set(1.3, 1, 1);
  nose.position.x = 0.82;
  auv.add(nose);

  const tailGeo = new THREE.ConeGeometry(0.28, 0.6, 14);
  tailGeo.rotateZ(Math.PI / 2);
  const tail = new THREE.Mesh(tailGeo, darkMat);
  tail.position.x = -1.06;
  auv.add(tail);

  const finGeo = new THREE.BoxGeometry(0.34, 0.04, 0.82);
  const hFin = new THREE.Mesh(finGeo, darkMat);
  hFin.position.set(-0.68, 0, 0);
  auv.add(hFin);

  const vFinGeo = new THREE.BoxGeometry(0.32, 0.58, 0.04);
  const vFin = new THREE.Mesh(vFinGeo, darkMat);
  vFin.position.set(-0.68, 0, 0);
  auv.add(vFin);

  // Forward optical scanner lens
  const lampGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const lamp = new THREE.Mesh(lampGeo, lightMat);
  lamp.position.set(1.12, -0.02, 0);
  auv.add(lamp);

  // Futuristic thruster wake cone
  const wakeGeo = new THREE.ConeGeometry(0.24, 1.65, 12, 1, true);
  wakeGeo.rotateZ(-Math.PI / 2);
  const wake = new THREE.Mesh(wakeGeo, wakeMat);
  wake.position.x = -2.1;
  auv.add(wake);

  disposables.push(hullGeo, noseGeo, tailGeo, finGeo, vFinGeo, lampGeo, wakeGeo);
  return auv;
}

export function buildArchitecture(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): BuiltArchitecture {
  const disposables: Array<{ dispose: () => void }> = [];
  const interactiveTargets: InteractiveTarget[] = [];
  const explodables: ExplodableShell[] = [];

  // Shared high-contrast futuristic PBR materials
  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0xb2c2d1,
    map: textures.hullAlbedo,
    bumpMap: textures.hullBump,
    bumpScale: 0.035,
    metalness: 0.88,
    roughness: 0.28,
    anisotropy: isSoftwareGl ? 0 : 0.5,
  });

  const anechoicHullMat = new THREE.MeshStandardMaterial({
    color: 0x3b4a59,
    map: textures.hullAnechoic,
    bumpMap: textures.hullBump,
    bumpScale: 0.06,
    metalness: 0.45,
    roughness: 0.62,
    side: THREE.DoubleSide,
  });

  const anechoicSolidMat = new THREE.MeshStandardMaterial({
    color: 0x3b4a59,
    map: textures.hullAnechoic,
    bumpMap: textures.hullBump,
    bumpScale: 0.05,
    metalness: 0.46,
    roughness: 0.62,
  });

  const hySteelRibMat = new THREE.MeshStandardMaterial({
    color: 0x8ea4b8,
    metalness: 0.9,
    roughness: 0.24,
  });

  const darkFrameMat = new THREE.MeshStandardMaterial({
    color: 0x1a2531,
    metalness: 0.62,
    roughness: 0.62,
  });

  const sealRingMat = new THREE.MeshStandardMaterial({
    color: 0xdca542,
    metalness: 0.72,
    roughness: 0.3,
  });

  const faradayHullMat = new THREE.MeshStandardMaterial({
    color: 0x5c6672,
    map: textures.faradayAlbedo,
    bumpMap: textures.hullBump,
    bumpScale: 0.055,
    metalness: 0.75,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });

  const copperRibMat = new THREE.MeshStandardMaterial({
    color: 0xc88246,
    metalness: 0.9,
    roughness: 0.22,
  });

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x485d70,
    map: textures.dockGrating,
    metalness: 0.56,
    roughness: 0.68,
  });

  const solarMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c274a,
    metalness: 0.45,
    roughness: 0.14,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
  });

  const domeGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    metalness: 0.08,
    roughness: 0.08,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 0.34,
    depthWrite: false,
    clearcoat: 1.0,
  });

  const auvYellowMat = new THREE.MeshStandardMaterial({
    color: 0xe3a528,
    metalness: 0.38,
    roughness: 0.38,
  });

  const concretePadMat = new THREE.MeshStandardMaterial({
    color: 0x48535e,
    metalness: 0.15,
    roughness: 0.86,
  });

  const viewportGlowMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.25,
    roughness: 0.18,
    metalness: 0.1,
  });

  const modeAccentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.45,
    roughness: 0.15,
    metalness: 0.2,
  });

  const bioGlowMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x16a34a,
    emissiveIntensity: 1.15,
    roughness: 0.22,
    metalness: 0.05,
    transparent: true,
    opacity: 0.88,
  });

  const cryoTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd0eef9,
    metalness: 0.65,
    roughness: 0.2,
  });

  const safetyYellowMat = new THREE.MeshStandardMaterial({
    color: 0xe6ab32,
    metalness: 0.24,
    roughness: 0.48,
  });

  const warningBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.1,
  });

  const auvBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.1,
  });

  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const holoMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.62,
    wireframe: true,
    depthWrite: false,
  });

  disposables.push(
    titaniumMat,
    anechoicHullMat,
    anechoicSolidMat,
    hySteelRibMat,
    darkFrameMat,
    sealRingMat,
    faradayHullMat,
    copperRibMat,
    deckMat,
    solarMat,
    domeGlassMat,
    auvYellowMat,
    concretePadMat,
    viewportGlowMat,
    modeAccentMat,
    bioGlowMat,
    cryoTrimMat,
    safetyYellowMat,
    warningBeaconMat,
    auvBeaconMat,
    wakeMat,
    holoMat,
  );

  // =========================================================================
  // 1. SHALLOW HUB + GEODESIC DOME + TIDAL TURBINE + MANGROVE / REEF
  // =========================================================================
  const shallowGroup = new THREE.Group();

  // --- Mangrove Islet Grove ---
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92, metalness: 0.02 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2b6e4a, roughness: 0.78, metalness: 0.03 });
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.3, 7);
  const rootGeo = new THREE.CylinderGeometry(0.05, 0.08, 1.85, 5);
  const crownGeo = new THREE.DodecahedronGeometry(1.45, 0);
  disposables.push(barkMat, leafMat, trunkGeo, rootGeo, crownGeo);

  const treePositions: Array<[number, number, number]> = [
    [-36, -15, 1.05], [-39.5, -13.5, 0.92], [-34.5, -18.5, 1.15],
    [-41, -17.5, 1.2], [-37.5, -20.2, 0.95], [-32.5, -14.8, 0.85],
    [-43, -15.2, 0.88], [-36.5, -11.8, 0.8],
  ];
  treePositions.forEach(([tx, tz, sc], idx) => {
    const gy = groundHeightAt(tx, tz);
    const tree = new THREE.Group();
    tree.position.set(tx, gy - 0.15, tz);
    tree.scale.setScalar(sc);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.position.y = 1.15;
    trunk.castShadow = true;
    tree.add(trunk);
    for (let r = 0; r < 5; r++) {
      const ang = (r / 5) * Math.PI * 2 + idx * 0.5;
      const root = new THREE.Mesh(rootGeo, barkMat);
      root.position.set(Math.cos(ang) * 0.42, 0.5, Math.sin(ang) * 0.42);
      root.rotation.z = Math.cos(ang) * -0.58;
      root.rotation.x = Math.sin(ang) * 0.58;
      tree.add(root);
    }
    for (let c = 0; c < 3; c++) {
      const crown = new THREE.Mesh(crownGeo, leafMat);
      const ca = c * 2.1 + idx;
      crown.position.set(Math.cos(ca) * 0.65, 2.55 + (c === 0 ? 0.55 : 0.1), Math.sin(ca) * 0.65);
      crown.scale.set(0.85 + (c % 2) * 0.28, 0.62, 0.85);
      crown.castShadow = true;
      tree.add(crown);
    }
    shallowGroup.add(tree);
  });

  // --- Instanced Seagrass Meadow ---
  const grassCount = 220;
  const grassGeo = new THREE.BoxGeometry(0.11, 1.0, 0.04);
  grassGeo.translate(0, 0.5, 0);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.02 });
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  const dummy = new THREE.Object3D();
  const grassColor = new THREE.Color();
  for (let i = 0; i < grassCount; i++) {
    const gx = -33 + Math.random() * 22;
    const gz = -15 + Math.random() * 26;
    const gy = groundHeightAt(gx, gz);
    if (gy > -0.6 || gy < -7.2) {
      dummy.scale.set(0, 0, 0);
    } else {
      dummy.position.set(gx, gy - 0.04, gz);
      dummy.rotation.set((Math.random() - 0.5) * 0.35, Math.random() * Math.PI, (Math.random() - 0.5) * 0.35);
      const s = 0.72 + Math.random() * 0.6;
      dummy.scale.set(s, s * (0.85 + Math.random() * 0.5), s);
    }
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);
    grassColor.setHSL(0.42 + (Math.random() - 0.5) * 0.05, 0.5, 0.28 + Math.random() * 0.14);
    grassMesh.setColorAt(i, grassColor);
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  shallowGroup.add(grassMesh);
  disposables.push(grassGeo, grassMat);

  // --- Coral Reef Colonies ---
  const coralColors = [0xd47f6a, 0xc99c62, 0x67b8a8, 0xb67b89];
  const coralBaseGeo = new THREE.CylinderGeometry(0.18, 0.36, 0.65, 8);
  const coralPlateGeo = new THREE.CylinderGeometry(0.95, 0.55, 0.22, 10);
  const coralBranchGeo = new THREE.ConeGeometry(0.14, 0.95, 6);
  const coralMats = coralColors.map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.86, metalness: 0.02 }));
  disposables.push(coralBaseGeo, coralPlateGeo, coralBranchGeo, ...coralMats);

  const reefCoords: Array<[number, number]> = [
    [-29, 7.5], [-26, 9.2], [-24, 7.8], [-31, 6.2],
    [-27.5, 5.4], [-22.5, 8.8], [-25, 10.6], [-30, 9.8],
    [-19.5, 6.8], [-28.8, 3.8], [-32, 3.2], [-21, 10.5],
  ];
  reefCoords.forEach(([cx, cz], idx) => {
    const cy = groundHeightAt(cx, cz);
    const colony = new THREE.Group();
    colony.position.set(cx, cy, cz);
    const mat = coralMats[idx % coralMats.length];
    if (idx % 2 === 0) {
      const stem = new THREE.Mesh(coralBaseGeo, mat);
      stem.position.y = 0.25;
      colony.add(stem);
      const plate = new THREE.Mesh(coralPlateGeo, mat);
      plate.position.y = 0.58;
      plate.scale.setScalar(0.85 + (idx % 3) * 0.22);
      colony.add(plate);
    } else {
      for (let b = 0; b < 4; b++) {
        const branch = new THREE.Mesh(coralBranchGeo, mat);
        const ang = (b / 4) * Math.PI * 2 + idx * 0.4;
        branch.position.set(Math.cos(ang) * 0.22, 0.36, Math.sin(ang) * 0.22);
        branch.rotation.z = Math.cos(ang) * -0.4;
        branch.rotation.x = Math.sin(ang) * 0.4;
        colony.add(branch);
      }
    }
    shallowGroup.add(colony);
  });

  // --- Shallow Hub Platform ---
  const hubPlatform = new THREE.Group();
  hubPlatform.position.set(SHALLOW_HUB_POS.x, 0, SHALLOW_HUB_POS.z);

  [[-4.2, -2.8], [4.2, -2.8], [-4.2, 2.8], [4.2, 2.8]].forEach(([px, pz]) => {
    const leg = createLegToGround(
      SHALLOW_HUB_POS.x + px,
      SHALLOW_HUB_POS.z + pz,
      1.0,
      0,
      0.34,
      hySteelRibMat,
      concretePadMat,
      disposables,
    );
    leg.position.set(px, 0, pz);
    hubPlatform.add(leg);
  });

  // Twin catamaran pontoons + cross-bracing
  const pontoonGeo = new THREE.CylinderGeometry(0.72, 0.72, 10.6, 16);
  pontoonGeo.rotateZ(Math.PI / 2);
  [-2.8, 2.8].forEach((pz) => {
    const pMesh = new THREE.Mesh(pontoonGeo, anechoicSolidMat);
    pMesh.position.set(0, -0.45, pz);
    pMesh.castShadow = true;
    hubPlatform.add(pMesh);
  });

  const mainDeckGeo = new THREE.BoxGeometry(10.8, 0.44, 7.6);
  const mainDeck = new THREE.Mesh(mainDeckGeo, deckMat);
  mainDeck.position.set(0, 0.85, 0);
  mainDeck.castShadow = true;
  mainDeck.receiveShadow = true;
  hubPlatform.add(mainDeck);

  // Submerged moonpool & spinning tidal micro-turbine rotor ring
  const moonGeo = new THREE.CylinderGeometry(1.85, 2.05, 2.35, 18);
  const moonMesh = new THREE.Mesh(moonGeo, titaniumMat);
  moonMesh.position.set(-0.4, -1.25, 0);
  hubPlatform.add(moonMesh);

  const moonRingGeo = new THREE.TorusGeometry(2.02, 0.12, 8, 28);
  moonRingGeo.rotateX(Math.PI / 2);
  const moonRing = new THREE.Mesh(moonRingGeo, viewportGlowMat);
  moonRing.position.set(-0.4, -1.85, 0);
  hubPlatform.add(moonRing);

  const tidalRotor = new THREE.Group();
  tidalRotor.position.set(-0.4, -2.55, 0);
  const bladeGeo = new THREE.BoxGeometry(0.32, 0.08, 1.85);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(bladeGeo, hySteelRibMat);
    blade.rotation.y = (b / 4) * Math.PI * 2;
    blade.rotation.x = 0.25;
    blade.position.set(Math.sin((b / 4) * Math.PI * 2) * 0.9, 0, Math.cos((b / 4) * Math.PI * 2) * 0.9);
    tidalRotor.add(blade);
  }
  const hubCylGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.4, 12);
  tidalRotor.add(new THREE.Mesh(hubCylGeo, sealRingMat));
  hubPlatform.add(tidalRotor);

  // Research laboratory cabin
  const cabinGeo = new THREE.BoxGeometry(4.6, 2.05, 4.0);
  const cabin = new THREE.Mesh(cabinGeo, titaniumMat);
  cabin.position.set(-2.0, 2.08, -0.5);
  cabin.castShadow = true;
  hubPlatform.add(cabin);

  const glassGeo = new THREE.BoxGeometry(4.68, 0.62, 3.05);
  const glass = new THREE.Mesh(glassGeo, viewportGlowMat);
  glass.position.set(-2.0, 2.28, -0.5);
  hubPlatform.add(glass);

  // Futuristic translucent geodesic observation dome beside cabin
  const geoDomeOuter = new THREE.IcosahedronGeometry(1.65, 1);
  const domeMesh = new THREE.Mesh(geoDomeOuter, domeGlassMat);
  domeMesh.position.set(2.2, 2.05, -1.2);
  hubPlatform.add(domeMesh);

  const domeWireGeo = new THREE.EdgesGeometry(geoDomeOuter);
  const domeWireMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.6 });
  const domeWire = new THREE.LineSegments(domeWireGeo, domeWireMat);
  domeWire.position.copy(domeMesh.position);
  hubPlatform.add(domeWire);

  // Twin tilted bifacial solar array wings
  const solarGeo = new THREE.BoxGeometry(4.8, 0.08, 2.4);
  [-1.9, 1.9].forEach((sz, idx) => {
    const sw = new THREE.Mesh(solarGeo, solarMat);
    sw.position.set(-2.0, 3.62, sz * 0.85 - 0.5);
    sw.rotation.x = idx === 0 ? -0.25 : 0.25;
    sw.castShadow = true;
    hubPlatform.add(sw);
  });

  // Sensor mast + beacon
  const mastGeo = new THREE.CylinderGeometry(0.11, 0.17, 3.8, 10);
  const mast = new THREE.Mesh(mastGeo, hySteelRibMat);
  mast.position.set(-3.8, 4.9, -2.1);
  hubPlatform.add(mast);

  const beaconGeo = new THREE.SphereGeometry(0.22, 10, 8);
  const beacon = new THREE.Mesh(beaconGeo, warningBeaconMat);
  beacon.position.set(-3.8, 6.85, -2.1);
  hubPlatform.add(beacon);

  // Cargo transfer dock + articulated crane arm + supply pod
  const dockGeo = new THREE.BoxGeometry(4.2, 0.32, 4.8);
  const dock = new THREE.Mesh(dockGeo, darkFrameMat);
  dock.position.set(6.5, 0.48, 0.5);
  hubPlatform.add(dock);

  const cargoGeo = new THREE.BoxGeometry(2.2, 1.4, 1.5);
  const cargo = new THREE.Mesh(cargoGeo, safetyYellowMat);
  cargo.position.set(6.4, 1.32, -0.5);
  hubPlatform.add(cargo);

  const craneBaseGeo = new THREE.CylinderGeometry(0.25, 0.34, 1.95, 10);
  const craneBase = new THREE.Mesh(craneBaseGeo, hySteelRibMat);
  craneBase.position.set(3.8, 1.95, 2.1);
  hubPlatform.add(craneBase);

  const craneBoomGeo = new THREE.BoxGeometry(3.6, 0.22, 0.22);
  const craneBoom = new THREE.Mesh(craneBoomGeo, safetyYellowMat);
  craneBoom.position.set(5.2, 3.0, 2.1);
  craneBoom.rotation.z = 0.24;
  hubPlatform.add(craneBoom);

  // Grid of 5 coral nursery racks
  const rackBarGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6);
  const plugGeo = new THREE.ConeGeometry(0.09, 0.22, 5);
  const nurseryOffsets: Array<[number, number]> = [
    [-3.8, 6.4], [-0.8, 6.8], [2.2, 6.6], [5.0, 6.0], [-2.2, 9.2],
  ];
  nurseryOffsets.forEach(([nx, nz]) => {
    const gy = groundHeightAt(SHALLOW_HUB_POS.x + nx, SHALLOW_HUB_POS.z + nz);
    const rack = new THREE.Group();
    rack.position.set(nx, gy + 0.05, nz);
    [-0.75, 0.75].forEach((side) => {
      const leg = new THREE.Mesh(rackBarGeo, hySteelRibMat);
      leg.position.set(0, 0.72, side * 0.45);
      leg.rotation.x = side > 0 ? -0.35 : 0.35;
      leg.scale.y = 0.75;
      rack.add(leg);
    });
    [0.55, 1.0].forEach((ry) => {
      const bar = new THREE.Mesh(rackBarGeo, darkFrameMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.y = ry;
      rack.add(bar);
      for (let p = -0.8; p <= 0.8; p += 0.4) {
        const plug = new THREE.Mesh(plugGeo, coralMats[Math.abs(Math.round(p * 5)) % coralMats.length]);
        plug.position.set(p, ry + 0.14, 0);
        rack.add(plug);
      }
    });
    hubPlatform.add(rack);
  });

  // Agile Shallow Micro-ROV inspecting coral nursery
  const microRov = buildMiniAuv(auvYellowMat, darkFrameMat, auvBeaconMat, wakeMat, disposables);
  microRov.scale.setScalar(0.68);
  shallowGroup.add(microRov);

  hubPlatform.add(
    createContactShadow(7.0, 6.0, groundHeightAt(SHALLOW_HUB_POS.x, SHALLOW_HUB_POS.z) + 0.08, textures.contactShadow, disposables),
  );
  shallowGroup.add(hubPlatform);

  registerTarget(
    interactiveTargets,
    'shallow-hub',
    hubPlatform,
    [13, 9, 8.8],
    [1.4, 1.8, 0],
    [0, 8.0, 0],
    [viewportGlowMat, warningBeaconMat],
    disposables,
  );

  disposables.push(
    pontoonGeo, mainDeckGeo, moonGeo, moonRingGeo, bladeGeo, hubCylGeo,
    cabinGeo, glassGeo, geoDomeOuter, domeWireGeo, domeWireMat,
    solarGeo, mastGeo, beaconGeo, dockGeo, cargoGeo, craneBaseGeo, craneBoomGeo,
    rackBarGeo, plugGeo,
  );

  // =========================================================================
  // 2. FUTURISTIC FLOATING HELIPAD (MODULAR & TOGGLEABLE)
  // =========================================================================
  const helipadGroup = new THREE.Group();
  helipadGroup.position.copy(HELIPAD_POS);

  const hDeckGeo = new THREE.CylinderGeometry(4.65, 4.65, 0.36, 8);
  const hDeckTopMat = new THREE.MeshStandardMaterial({
    map: textures.helipadDeck,
    roughness: 0.72,
    metalness: 0.22,
  });
  const hDeck = new THREE.Mesh(hDeckGeo, [darkFrameMat, hDeckTopMat, darkFrameMat]);
  hDeck.castShadow = true;
  hDeck.receiveShadow = true;
  helipadGroup.add(hDeck);

  // Glowing cyan precision aiming halo right above deck
  const haloGeo = new THREE.RingGeometry(3.25, 3.38, 48);
  haloGeo.rotateX(-Math.PI / 2);
  const halo = new THREE.Mesh(haloGeo, modeAccentMat);
  halo.position.y = 0.21;
  helipadGroup.add(halo);

  // Canted stabilizer pontoon outriggers
  const outGeo = new THREE.CylinderGeometry(0.55, 0.65, 8.6, 12);
  outGeo.rotateZ(Math.PI / 2);
  [-2.35, 2.35].forEach((pz) => {
    const pod = new THREE.Mesh(outGeo, anechoicSolidMat);
    pod.position.set(0, -0.62, pz);
    helipadGroup.add(pod);
  });

  // Perimeter safety ring + sequential approach light beads
  const railGeo = new THREE.TorusGeometry(4.82, 0.09, 8, 8);
  railGeo.rotateX(Math.PI / 2);
  railGeo.rotateY(Math.PI / 8);
  const rail = new THREE.Mesh(railGeo, hySteelRibMat);
  rail.position.y = 0.09;
  helipadGroup.add(rail);

  const hLights: THREE.Mesh[] = [];
  const hLightGeo = new THREE.SphereGeometry(0.16, 8, 6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const lm = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    const lMesh = new THREE.Mesh(hLightGeo, lm);
    lMesh.position.set(Math.cos(a) * 4.5, 0.27, Math.sin(a) * 4.5);
    helipadGroup.add(lMesh);
    hLights.push(lMesh);
    disposables.push(lm);
  }

  // Mooring chains
  const chainMat = new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.68 });
  [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]].forEach(([mx, mz]) => {
    const gy = groundHeightAt(HELIPAD_POS.x + mx, HELIPAD_POS.z + mz);
    const lGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(mx, -0.62, mz),
      new THREE.Vector3(mx * 1.35, gy - HELIPAD_POS.y, mz * 1.35),
    ]);
    helipadGroup.add(new THREE.Line(lGeo, chainMat));
    disposables.push(lGeo);
  });

  // Folding wind-cone mast
  const wMastGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.2, 8);
  const wMast = new THREE.Mesh(wMastGeo, hySteelRibMat);
  wMast.position.set(3.8, 1.1, -2.5);
  helipadGroup.add(wMast);
  const wConeGeo = new THREE.ConeGeometry(0.24, 1.1, 8, 1, true);
  wConeGeo.rotateZ(-Math.PI / 2);
  const wCone = new THREE.Mesh(wConeGeo, safetyYellowMat);
  wCone.position.set(4.35, 2.1, -2.5);
  helipadGroup.add(wCone);

  // Temporary crisis air-transfer eVTOL / heavy helicopter silhouette hovering on approach
  const evtolGroup = new THREE.Group();
  evtolGroup.position.set(0, 4.8, 0);
  const fGeo = new THREE.BoxGeometry(3.2, 0.95, 1.3);
  evtolGroup.add(new THREE.Mesh(fGeo, titaniumMat));
  const tailGeo = new THREE.BoxGeometry(2.2, 0.25, 0.25);
  const tail = new THREE.Mesh(tailGeo, darkFrameMat);
  tail.position.set(-2.5, 0.2, 0);
  evtolGroup.add(tail);
  const rotorGeo = new THREE.BoxGeometry(5.6, 0.06, 0.22);
  const rotor = new THREE.Mesh(rotorGeo, hySteelRibMat);
  rotor.position.y = 0.72;
  evtolGroup.add(rotor);
  const skidGeo = new THREE.BoxGeometry(2.6, 0.08, 0.12);
  [-0.58, 0.58].forEach((sz) => {
    const sk = new THREE.Mesh(skidGeo, darkFrameMat);
    sk.position.set(0, -0.68, sz);
    evtolGroup.add(sk);
  });
  evtolGroup.visible = false;
  helipadGroup.add(evtolGroup);
  disposables.push(fGeo, tailGeo, rotorGeo, skidGeo);

  // Floating gangway toward Shallow Hub
  const walkStart = new THREE.Vector3(-4.2, 0.05, 1.5);
  const walkEnd = new THREE.Vector3(
    SHALLOW_HUB_POS.x + 3.8 - HELIPAD_POS.x,
    0.48 - HELIPAD_POS.y,
    SHALLOW_HUB_POS.z - 2.6 - HELIPAD_POS.z,
  );
  const walkLen = walkStart.distanceTo(walkEnd);
  const walkGeo = new THREE.BoxGeometry(walkLen, 0.16, 1.2);
  const walk = new THREE.Mesh(walkGeo, deckMat);
  walk.position.lerpVectors(walkStart, walkEnd, 0.5);
  walk.lookAt(HELIPAD_POS.x + walkEnd.x, HELIPAD_POS.y + walkEnd.y, HELIPAD_POS.z + walkEnd.z);
  walk.rotateY(Math.PI / 2);
  helipadGroup.add(walk);

  registerTarget(
    interactiveTargets,
    'helipad',
    helipadGroup,
    [9.8, 2.4, 9.8],
    [0, 0.25, 0],
    [0, 2.6, 0],
    [warningBeaconMat],
    disposables,
  );
  disposables.push(hDeckGeo, hDeckTopMat, haloGeo, outGeo, railGeo, hLightGeo, chainMat, wMastGeo, wConeGeo, walkGeo);

  // =========================================================================
  // 3. DEEP VAULT — FUTURISTIC EXOSKELETON + EXPLODABLE INTERIORS
  // =========================================================================
  const vaultGroup = new THREE.Group();
  vaultGroup.position.copy(VAULT_CENTER);

  const HUB_ELEV = 3.05;
  const UNIT_ELEV = 2.45;
  const UNIT_RADIUS = 10.6;

  // Outer structural megastructure truss ring connecting all 4 Units diagonally
  const outerRingGeo = new THREE.TorusGeometry(UNIT_RADIUS, 0.22, 10, 64);
  outerRingGeo.rotateX(Math.PI / 2);
  const outerRing = new THREE.Mesh(outerRingGeo, hySteelRibMat);
  outerRing.position.y = 0.65;
  vaultGroup.add(outerRing);

  const upperRingGeo = new THREE.TorusGeometry(6.8, 0.14, 8, 48);
  upperRingGeo.rotateX(Math.PI / 2);
  const upperRing = new THREE.Mesh(upperRingGeo, modeAccentMat);
  upperRing.position.y = 1.1;
  vaultGroup.add(upperRing);

  // Lockdown shroud ring on seafloor
  const shroudRingGeo = new THREE.RingGeometry(15.0, 15.55, 64);
  shroudRingGeo.rotateX(-Math.PI / 2);
  const shroudRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shroudRing = new THREE.Mesh(shroudRingGeo, shroudRingMat);
  shroudRing.position.y = 0.2;
  vaultGroup.add(shroudRing);
  disposables.push(outerRingGeo, upperRingGeo, shroudRingGeo, shroudRingMat);

  // --- 3a. Central HUB (Explodable Upper Dome + Holographic Command Core) ---
  const centralHub = new THREE.Group();
  centralHub.position.set(0, HUB_ELEV, 0);

  // Lower spherical pressure bowl
  const lowerDomeGeo = new THREE.SphereGeometry(3.35, 36, 18, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  const lowerDome = new THREE.Mesh(lowerDomeGeo, titaniumMat);
  lowerDome.castShadow = true;
  lowerDome.receiveShadow = true;
  centralHub.add(lowerDome);

  // Upper spherical pressure dome (lifts smoothly in Exploded View!)
  const hubUpperGroup = new THREE.Group();
  const upperDomeGeo = new THREE.SphereGeometry(3.35, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const upperDome = new THREE.Mesh(upperDomeGeo, titaniumMat);
  upperDome.castShadow = true;
  hubUpperGroup.add(upperDome);

  // Cupola, viewport ring, retractable Lockdown shutter & transducer mast inside upper dome group
  const cupolaGeo = new THREE.CylinderGeometry(1.5, 2.02, 1.35, 24);
  const cupola = new THREE.Mesh(cupolaGeo, anechoicSolidMat);
  cupola.position.y = 3.0;
  hubUpperGroup.add(cupola);

  const hubWindowGeo = new THREE.TorusGeometry(1.68, 0.14, 10, 28);
  hubWindowGeo.rotateX(Math.PI / 2);
  const hubWindow = new THREE.Mesh(hubWindowGeo, modeAccentMat);
  hubWindow.position.y = 3.1;
  hubUpperGroup.add(hubWindow);

  const shutterGeo = new THREE.CylinderGeometry(1.82, 1.88, 0.68, 24, 1, true);
  const shutter = new THREE.Mesh(shutterGeo, anechoicSolidMat);
  shutter.position.y = 3.92;
  hubUpperGroup.add(shutter);

  const transMastGeo = new THREE.CylinderGeometry(0.18, 0.36, 1.6, 12);
  const transMast = new THREE.Mesh(transMastGeo, hySteelRibMat);
  transMast.position.y = 4.35;
  hubUpperGroup.add(transMast);

  const transDomeGeo = new THREE.SphereGeometry(0.35, 14, 10);
  const transDome = new THREE.Mesh(transDomeGeo, auvBeaconMat);
  transDome.position.y = 5.18;
  hubUpperGroup.add(transDome);

  centralHub.add(hubUpperGroup);
  explodables.push({ mesh: hubUpperGroup, baseY: 0, liftY: 4.9 });

  // Illuminated Interior Core inside Central HUB (revealed when upper dome lifts!)
  const hubInterior = new THREE.Group();
  const coreFloorGeo = new THREE.CylinderGeometry(3.15, 3.15, 0.22, 32);
  const coreFloor = new THREE.Mesh(coreFloorGeo, darkFrameMat);
  coreFloor.position.y = -0.1;
  hubInterior.add(coreFloor);

  // Holographic ocean-basin command table
  const holoTableGeo = new THREE.CylinderGeometry(1.15, 0.9, 0.95, 24);
  const holoTable = new THREE.Mesh(holoTableGeo, hySteelRibMat);
  holoTable.position.y = 0.5;
  hubInterior.add(holoTable);

  const holoGlobeGeo = new THREE.IcosahedronGeometry(0.78, 1);
  const holoGlobe = new THREE.Mesh(holoGlobeGeo, holoMat);
  holoGlobe.position.y = 1.62;
  hubInterior.add(holoGlobe);

  // Multi-ring fiber routing spine pillars around command table
  const pillarGeo = new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8);
  for (let i = 0; i < 6; i++) {
    const pa = (i / 6) * Math.PI * 2;
    const pil = new THREE.Mesh(pillarGeo, modeAccentMat);
    pil.position.set(Math.cos(pa) * 2.25, 1.0, Math.sin(pa) * 2.25);
    hubInterior.add(pil);
  }
  centralHub.add(hubInterior);

  // Equatorial machined flange ring
  const eqRingGeo = new THREE.TorusGeometry(3.52, 0.24, 14, 42);
  eqRingGeo.rotateX(Math.PI / 2);
  centralHub.add(new THREE.Mesh(eqRingGeo, hySteelRibMat));

  // 4 Variable buoyancy ballast saddle pods
  const ballastGeo = new THREE.CapsuleGeometry(0.6, 1.7, 8, 16);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tank = new THREE.Mesh(ballastGeo, anechoicSolidMat);
    tank.position.set(Math.cos(a) * 3.25, -1.05, Math.sin(a) * 3.25);
    tank.rotation.z = Math.cos(a) * -0.32;
    tank.rotation.x = Math.sin(a) * 0.32;
    centralHub.add(tank);
  }

  // 4 Grounded hydraulic anchor legs
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const lx = Math.cos(a) * 2.65;
    const lz = Math.sin(a) * 2.65;
    const leg = createLegToGround(
      VAULT_CENTER.x + lx,
      VAULT_CENTER.z + lz,
      -0.85,
      VAULT_CENTER.y + HUB_ELEV,
      0.3,
      darkFrameMat,
      concretePadMat,
      disposables,
    );
    leg.position.set(lx, 0, lz);
    centralHub.add(leg);
  }

  centralHub.add(createContactShadow(5.2, 5.2, -HUB_ELEV + 0.06, textures.contactShadow, disposables));
  vaultGroup.add(centralHub);

  registerTarget(
    interactiveTargets,
    'hub',
    centralHub,
    [7.5, 9.0, 7.5],
    [0, 1.3, 0],
    [0, 6.45, 0],
    [viewportGlowMat, auvBeaconMat, modeAccentMat],
    disposables,
  );

  disposables.push(
    lowerDomeGeo, upperDomeGeo, cupolaGeo, hubWindowGeo, shutterGeo,
    transMastGeo, transDomeGeo, coreFloorGeo, holoTableGeo, holoGlobeGeo,
    pillarGeo, eqRingGeo, ballastGeo,
  );

  // --- Radial Transfer Tunnels ---
  const tunnelGeo = new THREE.CylinderGeometry(1.04, 1.04, 4.4, 20);
  tunnelGeo.rotateZ(Math.PI / 2);
  const tunnelFlangeGeo = new THREE.TorusGeometry(1.16, 0.14, 10, 24);
  tunnelFlangeGeo.rotateY(Math.PI / 2);
  disposables.push(tunnelGeo, tunnelFlangeGeo);

  const unitAngles: Array<{ id: ModuleId; angleDeg: number }> = [
    { id: 'unit-1', angleDeg: 135 },
    { id: 'unit-2', angleDeg: -135 },
    { id: 'unit-3', angleDeg: -45 },
    { id: 'unit-4', angleDeg: 45 },
  ];

  let dockedAuv: THREE.Group | null = null;
  const patrolAuv = buildMiniAuv(auvYellowMat, darkFrameMat, auvBeaconMat, wakeMat, disposables);
  vaultGroup.add(patrolAuv);

  unitAngles.forEach(({ id, angleDeg }) => {
    const rad = THREE.MathUtils.degToRad(angleDeg);
    const ux = Math.cos(rad) * UNIT_RADIUS;
    const uz = Math.sin(rad) * UNIT_RADIUS;

    // Transfer tunnel
    const tunnelGroup = new THREE.Group();
    tunnelGroup.position.set(Math.cos(rad) * 5.0, UNIT_ELEV + 0.15, Math.sin(rad) * 5.0);
    tunnelGroup.rotation.y = -rad;
    tunnelGroup.add(new THREE.Mesh(tunnelGeo, titaniumMat));
    [-1.8, 0, 1.8].forEach((fx) => {
      const f = new THREE.Mesh(tunnelFlangeGeo, sealRingMat);
      f.position.x = fx;
      tunnelGroup.add(f);
    });
    vaultGroup.add(tunnelGroup);

    const unitGroup = new THREE.Group();
    unitGroup.position.set(ux, UNIT_ELEV, uz);
    unitGroup.rotation.y = -rad;

    const worldPos = new THREE.Vector3(ux, UNIT_ELEV, uz).add(VAULT_CENTER);

    // Grounded legs
    [-1.9, 1.9].forEach((lx) => {
      [-1.45, 1.45].forEach((lz) => {
        const leg = createLegToGround(
          worldPos.x,
          worldPos.z,
          -1.15,
          VAULT_CENTER.y + UNIT_ELEV,
          0.2,
          darkFrameMat,
          concretePadMat,
          disposables,
        );
        leg.position.set(lx, 0, lz);
        unitGroup.add(leg);
      });
    });

    unitGroup.add(createContactShadow(4.8, 3.4, -UNIT_ELEV + 0.05, textures.contactShadow, disposables));

    if (id === 'unit-1') {
      const { lower, upper } = buildSplitHemisphericalHull(2.0, 4.5, anechoicHullMat, hySteelRibMat, sealRingMat, modeAccentMat, disposables);
      unitGroup.add(lower, upper);
      explodables.push({ mesh: upper, baseY: 0, liftY: 3.4 });

      // Interior: Blade server racks + optical bench + tsunameter patch bay
      const rackGeo = new THREE.BoxGeometry(0.65, 1.45, 0.85);
      [-1.2, 0, 1.2].forEach((rx) => {
        const rack = new THREE.Mesh(rackGeo, darkFrameMat);
        rack.position.set(rx, 0.42, -0.78);
        lower.add(rack);
        const ledGeo = new THREE.BoxGeometry(0.5, 0.08, 0.04);
        const led = new THREE.Mesh(ledGeo, modeAccentMat);
        led.position.set(rx, 0.8, -0.34);
        lower.add(led);
        disposables.push(ledGeo);
      });
      const benchGeo = new THREE.BoxGeometry(2.4, 0.65, 0.72);
      const bench = new THREE.Mesh(benchGeo, hySteelRibMat);
      bench.position.set(0, 0.0, 0.72);
      lower.add(bench);

      // Upper dorsal acoustic fin lifts with upper shell
      const finGeo = new THREE.BoxGeometry(2.8, 0.9, 0.36);
      const fin = new THREE.Mesh(finGeo, titaniumMat);
      fin.position.set(0.3, 2.25, 0);
      upper.add(fin);

      // External cable-based tsunameter tripod
      const tripod = new THREE.Group();
      tripod.position.set(5.4, -UNIT_ELEV + 0.05, 1.15);
      const legGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.15, 6);
      for (let i = 0; i < 3; i++) {
        const ta = (i / 3) * Math.PI * 2;
        const tl = new THREE.Mesh(legGeo, hySteelRibMat);
        tl.position.set(Math.cos(ta) * 0.56, 0.82, Math.sin(ta) * 0.56);
        tl.rotation.z = Math.cos(ta) * 0.42;
        tl.rotation.x = Math.sin(ta) * -0.42;
        tripod.add(tl);
      }
      const gaugeGeo = new THREE.CylinderGeometry(0.4, 0.44, 1.0, 14);
      const gauge = new THREE.Mesh(gaugeGeo, safetyYellowMat);
      gauge.position.y = 1.48;
      tripod.add(gauge);
      const bGeo = new THREE.SphereGeometry(0.2, 10, 8);
      const tb = new THREE.Mesh(bGeo, auvBeaconMat);
      tb.position.y = 2.15;
      tripod.add(tb);
      unitGroup.add(tripod);

      const uCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(3.4, -0.6, 0.4),
        new THREE.Vector3(4.2, -1.9, 0.7),
        new THREE.Vector3(5.2, -1.7, 1.05),
      ]);
      const uGeo = new THREE.TubeGeometry(uCurve, 16, 0.075, 6, false);
      unitGroup.add(new THREE.Mesh(uGeo, safetyYellowMat));

      registerTarget(interactiveTargets, 'unit-1', unitGroup, [8.6, 5.4, 5.2], [0.4, 0.4, 0], [0, 4.1, 0], [viewportGlowMat, auvBeaconMat], disposables);
      disposables.push(rackGeo, benchGeo, finGeo, legGeo, gaugeGeo, bGeo, uGeo);
    } else if (id === 'unit-2') {
      const { lower, upper } = buildSplitHemisphericalHull(2.28, 5.0, titaniumMat, hySteelRibMat, sealRingMat, modeAccentMat, disposables);
      unitGroup.add(lower, upper);
      explodables.push({ mesh: upper, baseY: 0, liftY: 3.8 });

      // Interior: Terraced selective evacuation living pods + CO2 scrubber (NO clinic/medical!)
      const podBoxGeo = new THREE.BoxGeometry(1.15, 0.72, 0.9);
      [-1.5, 0, 1.5].forEach((px) => {
        const b1 = new THREE.Mesh(podBoxGeo, anechoicSolidMat);
        b1.position.set(px, 0.1, -0.95);
        lower.add(b1);
        const b2 = new THREE.Mesh(podBoxGeo, safetyYellowMat);
        b2.scale.set(0.9, 0.85, 0.85);
        b2.position.set(px, 0.88, -0.95);
        lower.add(b2);
      });
      const scrubGeo = new THREE.CylinderGeometry(0.45, 0.45, 1.3, 14);
      const scrub = new THREE.Mesh(scrubGeo, cryoTrimMat);
      scrub.position.set(0, 0.4, 1.0);
      lower.add(scrub);

      // Warm circadian lighting strip + biophilic moss accent inside Unit 2 interior
      const circadianMat = new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.1,
        roughness: 0.3,
      });
      const circBarGeo = new THREE.BoxGeometry(4.1, 0.12, 0.28);
      const circBar = new THREE.Mesh(circBarGeo, circadianMat);
      circBar.position.set(0, 1.45, -0.2);
      lower.add(circBar);

      const bioWallGeo = new THREE.BoxGeometry(1.1, 1.15, 0.12);
      const bioWall = new THREE.Mesh(bioWallGeo, bioGlowMat);
      bioWall.position.set(-1.3, 0.45, 1.12);
      lower.add(bioWall);

      // Over-capacity warning halo ring around Unit 2 (visible only when N > designCapacity)
      const ocRingGeo = new THREE.RingGeometry(3.4, 3.85, 48);
      ocRingGeo.rotateX(-Math.PI / 2);
      const ocRingMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ocRing = new THREE.Mesh(ocRingGeo, ocRingMat);
      ocRing.name = 'unit2-overcap-ring';
      ocRing.position.y = -UNIT_ELEV + 0.22;
      unitGroup.add(ocRing);
      disposables.push(circadianMat, circBarGeo, bioWallGeo, ocRingGeo, ocRingMat);

      // External Hyperbaric Docking Pod (personnel transfer sphere only)
      const podStemGeo = new THREE.CylinderGeometry(0.9, 1.05, 1.55, 16);
      podStemGeo.rotateZ(Math.PI / 2);
      const podStem = new THREE.Mesh(podStemGeo, hySteelRibMat);
      podStem.position.set(4.6, 0.1, 0);
      lower.add(podStem);

      const podSphereGeo = new THREE.SphereGeometry(1.22, 22, 16);
      const podSphere = new THREE.Mesh(podSphereGeo, safetyYellowMat);
      podSphere.position.set(5.65, 0.1, 0);
      lower.add(podSphere);

      const podRingGeo = new THREE.TorusGeometry(0.88, 0.14, 10, 24);
      podRingGeo.rotateY(Math.PI / 2);
      const podRing = new THREE.Mesh(podRingGeo, darkFrameMat);
      podRing.position.set(6.7, 0.1, 0);
      lower.add(podRing);

      // Airlock chamber on upper shell
      const airlockGeo = new THREE.CylinderGeometry(1.02, 1.18, 1.4, 18);
      const airlock = new THREE.Mesh(airlockGeo, anechoicSolidMat);
      airlock.position.set(0.2, 2.6, 0);
      upper.add(airlock);

      const hatchGeo = new THREE.TorusGeometry(0.96, 0.11, 10, 24);
      hatchGeo.rotateX(Math.PI / 2);
      const hatch = new THREE.Mesh(hatchGeo, sealRingMat);
      hatch.position.set(0.2, 3.3, 0);
      upper.add(hatch);

      registerTarget(interactiveTargets, 'unit-2', unitGroup, [10.4, 6.0, 5.4], [1.2, 0.6, 0], [0.4, 4.55, 0], [viewportGlowMat], disposables);
      disposables.push(podBoxGeo, scrubGeo, podStemGeo, podSphereGeo, podRingGeo, airlockGeo, hatchGeo);
    } else if (id === 'unit-3') {
      const { lower, upper } = buildSplitHemisphericalHull(2.1, 4.85, anechoicHullMat, hySteelRibMat, sealRingMat, bioGlowMat, disposables);
      unitGroup.add(lower, upper);
      explodables.push({ mesh: upper, baseY: 0, liftY: 3.6 });

      // Interior: Vertical emerald photobioreactor columns + LN2 cryo seed dewar drums
      const colGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.65, 14);
      [-1.55, -0.75, 0.05].forEach((cx) => {
        [-0.75, 0.75].forEach((cz) => {
          const col = new THREE.Mesh(colGeo, bioGlowMat);
          col.position.set(cx, 0.52, cz);
          lower.add(col);
        });
      });
      const dewarGeo = new THREE.CylinderGeometry(0.45, 0.45, 1.45, 16);
      [-0.65, 0.65].forEach((dz) => {
        const dw = new THREE.Mesh(dewarGeo, cryoTrimMat);
        dw.position.set(1.45, 0.42, dz);
        lower.add(dw);
      });

      // Tiered hydroponic/sprouting rack beside photobioreactor columns
      const trayGeo = new THREE.BoxGeometry(1.1, 0.12, 0.52);
      [0.12, 0.52, 0.92].forEach((ty) => {
        const tray = new THREE.Mesh(trayGeo, bioGlowMat);
        tray.position.set(0.7, ty, 0.0);
        lower.add(tray);
      });
      disposables.push(trayGeo);

      // External twin cryo-vault pods (< -150°C) & radiator fins
      const cryoGeo = new THREE.CylinderGeometry(0.7, 0.7, 2.25, 16);
      [-0.88, 0.88].forEach((cz) => {
        const pod = new THREE.Mesh(cryoGeo, cryoTrimMat);
        pod.position.set(3.92, 0.15, cz);
        lower.add(pod);
      });
      const tubeGeo = new THREE.CylinderGeometry(0.22, 0.22, 4.0, 12);
      tubeGeo.rotateZ(Math.PI / 2);
      [-1.82, 1.82].forEach((sideZ) => {
        [1.1, 1.62].forEach((ty) => {
          const tube = new THREE.Mesh(tubeGeo, bioGlowMat);
          tube.position.set(0, ty, sideZ);
          upper.add(tube);
        });
      });

      registerTarget(interactiveTargets, 'unit-3', unitGroup, [9.6, 5.6, 5.4], [0.8, 0.6, 0], [0.2, 4.3, 0], [bioGlowMat], disposables);
      disposables.push(colGeo, dewarGeo, cryoGeo, tubeGeo);
    } else if (id === 'unit-4') {
      const { lower, upper } = buildSplitHemisphericalHull(2.1, 4.85, faradayHullMat, copperRibMat, sealRingMat, modeAccentMat, disposables);
      unitGroup.add(lower, upper);
      explodables.push({ mesh: upper, baseY: 0, liftY: 3.6 });

      // Interior: Solid-state battery blade banks + copper Faraday data monoliths + RO tanks
      const bladeGeo = new THREE.BoxGeometry(0.55, 1.38, 1.35);
      [-1.4, -0.65].forEach((bx) => {
        const b = new THREE.Mesh(bladeGeo, safetyYellowMat);
        b.position.set(bx, 0.4, 0.1);
        lower.add(b);
      });
      const monoGeo = new THREE.BoxGeometry(1.1, 1.55, 1.45);
      const mono = new THREE.Mesh(monoGeo, copperRibMat);
      mono.position.set(0.55, 0.46, -0.15);
      lower.add(mono);
      const roGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.35, 12);
      const ro = new THREE.Mesh(roGeo, cryoTrimMat);
      ro.position.set(1.65, 0.35, 0.65);
      lower.add(ro);

      // Faraday longitudinal copper ribs on upper shell
      const busGeo = new THREE.BoxGeometry(4.5, 0.12, 0.14);
      [-0.75, 0, 0.75].forEach((ba) => {
        const bar = new THREE.Mesh(busGeo, copperRibMat);
        bar.position.set(0, Math.cos(ba) * 2.18, Math.sin(ba) * 2.18);
        bar.rotation.x = ba;
        upper.add(bar);
      });

      // External power reserve racks
      const battGeo = new THREE.CylinderGeometry(0.42, 0.42, 3.25, 14);
      battGeo.rotateZ(Math.PI / 2);
      [-2.38, 2.38].forEach((bz) => {
        const b1 = new THREE.Mesh(battGeo, darkFrameMat);
        b1.position.set(-0.2, -0.45, bz);
        lower.add(b1);
        const b2 = new THREE.Mesh(battGeo, safetyYellowMat);
        b2.position.set(-0.2, 0.45, bz);
        lower.add(b2);
      });

      // Futuristic open-frame AUV/ROV hangar dock + robotic gantry arch
      const dockFrame = new THREE.Group();
      dockFrame.position.set(4.9, -0.35, 0);
      const beamGeo = new THREE.BoxGeometry(3.4, 0.14, 0.14);
      [[-1.08, -1.0], [-1.08, 1.0], [1.08, -1.0], [1.08, 1.0]].forEach(([by, bz]) => {
        const b = new THREE.Mesh(beamGeo, hySteelRibMat);
        b.position.set(0, by, bz);
        dockFrame.add(b);
      });
      const gantryGeo = new THREE.TorusGeometry(1.42, 0.1, 8, 20, Math.PI);
      const gantry = new THREE.Mesh(gantryGeo, modeAccentMat);
      gantry.rotation.y = Math.PI / 2;
      gantry.position.set(1.5, -0.25, 0);
      dockFrame.add(gantry);

      const dFloorGeo = new THREE.BoxGeometry(3.4, 0.12, 2.2);
      const dFloor = new THREE.Mesh(dFloorGeo, deckMat);
      dFloor.position.set(0, -1.12, 0);
      dockFrame.add(dFloor);

      dockedAuv = buildMiniAuv(auvYellowMat, darkFrameMat, auvBeaconMat, wakeMat, disposables);
      dockedAuv.position.set(0.1, -0.35, 0);
      dockFrame.add(dockedAuv);
      lower.add(dockFrame);

      // Docked personnel/cargo transfer capsule beside Unit 4 hangar
      const capGeo = new THREE.CapsuleGeometry(0.48, 0.95, 8, 14);
      const capsule = new THREE.Mesh(capGeo, titaniumMat);
      capsule.position.set(3.2, 0.2, 2.35);
      capsule.rotation.z = Math.PI / 2;
      lower.add(capsule);
      disposables.push(capGeo);

      registerTarget(interactiveTargets, 'unit-4', unitGroup, [10.4, 5.6, 6.0], [1.1, 0.5, 0], [0.4, 4.15, 0], [auvBeaconMat], disposables);
      disposables.push(bladeGeo, monoGeo, roGeo, busGeo, battGeo, beamGeo, gantryGeo, dFloorGeo);
    }

    vaultGroup.add(unitGroup);
  });

  // Pre-allocated animation vectors
  const _patrolPos = new THREE.Vector3();
  const _nextPos = new THREE.Vector3();
  const _rovPos = new THREE.Vector3();
  const _cCyan = new THREE.Color(0x22d3ee);
  const _cAmber = new THREE.Color(0xf59e0b);
  const _cRed = new THREE.Color(0xef4444);
  const _cTmp = new THREE.Color();

  return {
    shallowGroup,
    helipadGroup,
    vaultGroup,
    interactiveTargets,
    getPatrolAuvPosition: () => _patrolPos.copy(patrolAuv.position).add(VAULT_CENTER),
    getMicroRovPosition: () => _rovPos.copy(microRov.position),
    update: (
      elapsed: number,
      _delta: number,
      lockdownFactor: number,
      recoveryFactor: number,
      explodeFactor: number,
      isOverCapacity: boolean,
      showAirTransfer: boolean,
      selectedModule: ModuleId | null,
      hoveredModule: ModuleId | null,
    ) => {
      // Smoothly lift upper cutaway shells to expose interior subsystems
      for (let i = 0; i < explodables.length; i++) {
        const ex = explodables[i];
        ex.mesh.position.y = ex.baseY + ex.liftY * explodeFactor;
      }

      // Spin holographic command basin globe inside Central HUB
      holoGlobe.rotation.y = elapsed * 0.55;
      holoGlobe.rotation.x = Math.sin(elapsed * 0.4) * 0.18;

      // Spin tidal micro-turbine rotor under Shallow Hub moonpool
      tidalRotor.rotation.y = elapsed * THREE.MathUtils.lerp(1.4, 0.5, lockdownFactor);

      // Update Lockdown shutter & mode accent colors
      shutter.position.y = THREE.MathUtils.lerp(3.92, 3.12, lockdownFactor);

      _cTmp.copy(_cCyan);
      if (recoveryFactor > 0.01) _cTmp.lerp(_cAmber, recoveryFactor);
      if (lockdownFactor > 0.01) _cTmp.lerp(_cRed, lockdownFactor);
      modeAccentMat.color.copy(_cTmp);
      modeAccentMat.emissive.copy(_cTmp);
      modeAccentMat.emissiveIntensity = THREE.MathUtils.lerp(1.45, 0.55, lockdownFactor);

      shroudRingMat.opacity = lockdownFactor * (0.3 + Math.sin(elapsed * 1.4) * 0.08);
      shroudRingMat.color.copy(recoveryFactor > 0.1 ? _cAmber : _cRed);

      // Toggle Unit 2 over-capacity warning ring
      const ocMesh = vaultGroup.getObjectByName('unit2-overcap-ring') as THREE.Mesh | undefined;
      if (ocMesh) {
        const ocMat = ocMesh.material as THREE.MeshBasicMaterial;
        ocMat.opacity = isOverCapacity ? 0.5 + Math.sin(elapsed * 4.5) * 0.25 : 0;
        ocMesh.scale.setScalar(isOverCapacity ? 1.0 + Math.sin(elapsed * 3.0) * 0.08 : 1.0);
      }

      // Dim viewport/beacons during Lockdown
      viewportGlowMat.emissiveIntensity = THREE.MathUtils.lerp(1.25, 0.28, lockdownFactor);
      bioGlowMat.emissiveIntensity = THREE.MathUtils.lerp(1.18, 0.58, lockdownFactor);
      auvBeaconMat.emissiveIntensity = THREE.MathUtils.lerp(1.5, 0.38, lockdownFactor);

      // Helipad bob + sequential approach landing lights chase
      helipadGroup.position.y = HELIPAD_POS.y + Math.sin(elapsed * 1.05) * 0.09;
      helipadGroup.rotation.z = Math.sin(elapsed * 0.7) * 0.012;
      hLights.forEach((lm, i) => {
        const mat = lm.material as THREE.MeshStandardMaterial;
        const pulse = Math.max(0, Math.sin(elapsed * 3.8 - i * 0.78));
        mat.emissiveIntensity = THREE.MathUtils.lerp(0.35 + pulse * 1.4, 0.12, lockdownFactor);
      });

      // Crisis air-transfer eVTOL/helicopter hovering animation during Tsunami / Flood
      evtolGroup.visible = showAirTransfer && helipadGroup.visible;
      if (evtolGroup.visible) {
        rotor.rotation.y = elapsed * 14.0;
        evtolGroup.position.y = 3.2 + Math.sin(elapsed * 1.5) * 0.45;
      }

      // Patrolling long-range AUV orbiting Deep Vault perimeter
      const auvSpeed = THREE.MathUtils.lerp(0.26, 0.06, lockdownFactor);
      const t = elapsed * auvSpeed;
      const rx = 15.2;
      const rz = 12.8;
      _patrolPos.set(Math.cos(t) * rx, 6.4 + Math.sin(t * 2.1) * 0.85, Math.sin(t) * rz);
      _nextPos.set(Math.cos(t + 0.05) * rx, 6.4 + Math.sin((t + 0.05) * 2.1) * 0.85, Math.sin(t + 0.05) * rz);
      patrolAuv.position.copy(_patrolPos);
      patrolAuv.lookAt(_nextPos.x + VAULT_CENTER.x, _nextPos.y + VAULT_CENTER.y, _nextPos.z + VAULT_CENTER.z);
      patrolAuv.rotateY(-Math.PI / 2);

      // Agile Shallow micro-ROV gently inspecting coral nursery racks
      const rt = elapsed * 0.38;
      microRov.position.set(
        SHALLOW_HUB_POS.x + 1.0 + Math.cos(rt) * 4.5,
        -2.3 + Math.sin(rt * 2.0) * 0.35,
        SHALLOW_HUB_POS.z + 6.8 + Math.sin(rt) * 2.0,
      );
      microRov.rotation.y = -rt + Math.PI / 2;

      if (dockedAuv) {
        dockedAuv.position.y = -0.35 + Math.sin(elapsed * 1.8) * 0.03;
      }

      // Subtle hover/select scale cue
      interactiveTargets.forEach((target) => {
        const isSelected = target.moduleId === selectedModule;
        const isHovered = target.moduleId === hoveredModule;
        target.root.scale.setScalar(isSelected ? 1.018 : isHovered ? 1.01 : 1.0);
      });
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
