import * as THREE from 'three';
import {
  ALKI_ROUTES,
  FAULT_LINES,
  geoToMapXZ,
  INDONESIA_ISLANDS,
  INDONESIA_NODES,
  POPULATION_CLUSTERS,
  type IndonesiaNode,
  type MapOverlayState,
} from '../data/indonesiaNodes';

export interface MapPinAnchor {
  node: IndonesiaNode;
  collider: THREE.Mesh;
  labelAnchor: THREE.Vector3;
  root: THREE.Group;
  ringMesh: THREE.Mesh;
  pillarMat: THREE.MeshStandardMaterial;
}

export interface IndonesiaMapRig {
  group: THREE.Group;
  pinAnchors: MapPinAnchor[];
  update: (
    elapsed: number,
    overlays: MapOverlayState,
    activeNodeId: string,
    cableCut: boolean,
    isOverCapacity: boolean,
  ) => void;
  dispose: () => void;
}

export function buildIndonesiaMap(): IndonesiaMapRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const pinAnchors: MapPinAnchor[] = [];

  // 1. Bathymetric relief ocean plate (subtle curved dish feel)
  const plateGeo = new THREE.PlaneGeometry(92, 46, 64, 32);
  plateGeo.rotateX(-Math.PI / 2);
  const pPos = plateGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pPos.count; i++) {
    const x = pPos.getX(i);
    const z = pPos.getZ(i);
    // Gentle curvature simulating macro globe slice + slight deep trench variation
    const curveDrop = -(x * x * 0.0014 + z * z * 0.0022);
    const ridge = Math.sin(x * 0.14) * Math.cos(z * 0.16) * 0.18;
    pPos.setY(i, curveDrop + ridge - 0.15);
  }
  plateGeo.computeVertexNormals();

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x091d32,
    roughness: 0.78,
    metalness: 0.25,
  });
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.receiveShadow = true;
  group.add(plateMesh);
  disposables.push(plateGeo, plateMat);

  // Subtle lat/lon survey graticule lines
  const gridMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14 });
  for (let lon = 95; lon <= 140; lon += 5) {
    const pts: THREE.Vector3[] = [];
    for (let lat = -12; lat <= 6; lat += 2) {
      const [x, z] = geoToMapXZ(lon, lat);
      const y = -(x * x * 0.0014 + z * z * 0.0022) - 0.04;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(g, gridMat));
    disposables.push(g);
  }
  for (let lat = -10; lat <= 6; lat += 4) {
    const pts: THREE.Vector3[] = [];
    for (let lon = 94; lon <= 142; lon += 2) {
      const [x, z] = geoToMapXZ(lon, lat);
      const y = -(x * x * 0.0014 + z * z * 0.0022) - 0.04;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(g, gridMat));
    disposables.push(g);
  }
  disposables.push(gridMat);

  function mapSurfaceY(x: number, z: number): number {
    return -(x * x * 0.0014 + z * z * 0.0022);
  }

  // 2. Extruded Indonesian Island Coastlines with crisp rim edges
  const islandRimMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.68 });
  disposables.push(islandRimMat);

  INDONESIA_ISLANDS.forEach((isl) => {
    const shape = new THREE.Shape();
    isl.poly.forEach(([lon, lat], idx) => {
      const [x, z] = geoToMapXZ(lon, lat);
      // Shape is in XY plane; after rotateX(-PI/2), shape Y maps to -Z
      if (idx === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.68,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);

    // Conform gently to curved ocean plate
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, pos.getY(i) + mapSurfaceY(x, z));
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(isl.color),
      roughness: 0.72,
      metalness: 0.16,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const rimPts = isl.poly.map(([lon, lat]) => {
      const [x, z] = geoToMapXZ(lon, lat);
      return new THREE.Vector3(x, mapSurfaceY(x, z) + 0.85, z);
    });
    rimPts.push(rimPts[0].clone());
    const rimGeo = new THREE.BufferGeometry().setFromPoints(rimPts);
    group.add(new THREE.Line(rimGeo, islandRimMat));

    disposables.push(geo, mat, rimGeo);
  });

  // 3. OVERLAY: Jalur ALKI I–III
  const alkiGroup = new THREE.Group();
  ALKI_ROUTES.forEach((route) => {
    const pts = route.pts.map(([lon, lat]) => {
      const [x, z] = geoToMapXZ(lon, lat);
      return new THREE.Vector3(x, mapSurfaceY(x, z) + 0.25, z);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.14, 6, false);
    const mat = new THREE.MeshBasicMaterial({
      color: route.color,
      transparent: true,
      opacity: 0.65,
    });
    alkiGroup.add(new THREE.Mesh(tubeGeo, mat));
    disposables.push(tubeGeo, mat);
  });
  group.add(alkiGroup);

  // 4. OVERLAY: Zona Sesar / Megathrust (Referensi)
  const faultGroup = new THREE.Group();
  const faultMat = new THREE.LineDashedMaterial({
    color: 0xf97316,
    dashSize: 0.9,
    gapSize: 0.55,
    transparent: true,
    opacity: 0.92,
  });
  const faultGlowMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  FAULT_LINES.forEach((fl) => {
    const pts = fl.pts.map(([lon, lat]) => {
      const [x, z] = geoToMapXZ(lon, lat);
      return new THREE.Vector3(x, mapSurfaceY(x, z) + 0.34, z);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(48));
    const line = new THREE.Line(lineGeo, faultMat);
    line.computeLineDistances();
    faultGroup.add(line);

    const bandGeo = new THREE.TubeGeometry(curve, 40, 0.35, 6, false);
    faultGroup.add(new THREE.Mesh(bandGeo, faultGlowMat));
    disposables.push(lineGeo, bandGeo);
  });
  group.add(faultGroup);
  disposables.push(faultMat, faultGlowMat);

  // 5. OVERLAY: Kepadatan Penduduk (Skematik)
  const popGroup = new THREE.Group();
  const popDiscGeo = new THREE.CircleGeometry(1, 24);
  popDiscGeo.rotateX(-Math.PI / 2);
  const popBarGeo = new THREE.CylinderGeometry(0.28, 0.38, 1, 10);
  const popBarMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.72,
    transparent: true,
    opacity: 0.76,
    roughness: 0.35,
  });
  POPULATION_CLUSTERS.forEach(([lon, lat, w]) => {
    const [x, z] = geoToMapXZ(lon, lat);
    const sy = mapSurfaceY(x, z) + 0.85;
    const discMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.16 + w * 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const disc = new THREE.Mesh(popDiscGeo, discMat);
    disc.position.set(x, sy + 0.04, z);
    disc.scale.setScalar(1.2 + w * 2.2);
    popGroup.add(disc);

    const barH = 0.6 + w * 2.8;
    const bar = new THREE.Mesh(popBarGeo, popBarMat);
    bar.position.set(x, sy + barH * 0.5, z);
    bar.scale.y = barH;
    popGroup.add(bar);
    disposables.push(discMat);
  });
  group.add(popGroup);
  disposables.push(popDiscGeo, popBarGeo, popBarMat);

  // 6. OVERLAY: Subsea Backbone Cable Mesh + AI Reroute Animation
  const cablesGroup = new THREE.Group();
  const nodeCoords: Record<string, THREE.Vector3> = {};
  INDONESIA_NODES.forEach((n) => {
    const [x, z] = geoToMapXZ(n.lon, n.lat);
    nodeCoords[n.id] = new THREE.Vector3(x, mapSurfaceY(x, z) + 0.42, z);
  });

  const cablePairs: Array<[string, string, boolean, boolean]> = [
    ['sumatra-barat', 'selat-sunda', false, false],
    ['selat-sunda', 'laut-jawa', false, false],
    ['laut-jawa', 'timur-jawa', false, false],
    ['timur-jawa', 'bali-lombok', false, false],
    ['laut-jawa', 'selat-makassar', true, false],   // Primary trunk (severed during sabotage)
    ['timur-jawa', 'selat-makassar', false, true],  // AI reroute alternate path
    ['bali-lombok', 'maluku-banda', false, true],
    ['selat-makassar', 'maluku-banda', false, false],
    ['maluku-banda', 'papua-sorong', false, false],
    ['selat-sunda', 'selat-makassar', false, true],
  ];

  interface MapCable {
    curve: THREE.CatmullRomCurve3;
    mat: THREE.MeshBasicMaterial;
    isPrimary: boolean;
    isReroute: boolean;
    packets: THREE.Mesh[];
  }
  const mapCables: MapCable[] = [];
  const pktGeo = new THREE.SphereGeometry(0.24, 8, 6);
  const pktNormalMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const pktRerouteMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  disposables.push(pktGeo, pktNormalMat, pktRerouteMat);

  cablePairs.forEach(([aId, bId, isPrimary, isReroute]) => {
    const a = nodeCoords[aId];
    const b = nodeCoords[bId];
    const mid = new THREE.Vector3().lerpVectors(a, b, 0.5);
    mid.y += 1.05;
    if (isReroute) mid.z += 0.85;
    const curve = new THREE.CatmullRomCurve3([a, mid, b]);
    const tGeo = new THREE.TubeGeometry(curve, 24, 0.085, 6, false);
    const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 });
    cablesGroup.add(new THREE.Mesh(tGeo, mat));
    disposables.push(tGeo, mat);

    const packets: THREE.Mesh[] = [];
    for (let i = 0; i < 2; i++) {
      const pm = new THREE.Mesh(pktGeo, pktNormalMat);
      cablesGroup.add(pm);
      packets.push(pm);
    }
    mapCables.push({ curve, mat, isPrimary, isReroute, packets });
  });
  group.add(cablesGroup);

  // 7. CLICKABLE NODE PINS (Layer 2 for isolated map raycasting)
  const pinStemGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.2, 10);
  const pinHeadGeo = new THREE.OctahedronGeometry(0.62, 0);
  const pinRingGeo = new THREE.RingGeometry(0.95, 1.28, 32);
  pinRingGeo.rotateX(-Math.PI / 2);
  const colGeo = new THREE.CylinderGeometry(1.75, 1.75, 4.2, 12);
  const colMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(pinStemGeo, pinHeadGeo, pinRingGeo, colGeo, colMat);

  INDONESIA_NODES.forEach((node) => {
    const [x, z] = geoToMapXZ(node.lon, node.lat);
    const sy = mapSurfaceY(x, z) + 0.18;

    const root = new THREE.Group();
    root.position.set(x, sy, z);

    const baseColor =
      node.category === 'primary'
        ? 0x2dd4bf
        : node.category === 'java-cluster'
          ? 0x38bdf8
          : 0x94a3b8;

    const pillarMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: baseColor,
      emissiveIntensity: node.category === 'primary' ? 1.4 : 0.95,
      roughness: 0.25,
      metalness: 0.35,
    });

    const stem = new THREE.Mesh(pinStemGeo, pillarMat);
    stem.position.y = node.category === 'primary' ? 1.55 : 1.1;
    stem.scale.y = node.category === 'primary' ? 1.35 : 0.95;
    root.add(stem);

    const head = new THREE.Mesh(pinHeadGeo, pillarMat);
    head.position.y = node.category === 'primary' ? 3.25 : 2.35;
    if (node.category === 'primary') head.scale.setScalar(1.25);
    root.add(head);

    const ringMat = new THREE.MeshBasicMaterial({
      color: baseColor,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(pinRingGeo, ringMat);
    ringMesh.position.y = 0.22;
    root.add(ringMesh);

    const collider = new THREE.Mesh(colGeo, colMat);
    collider.position.y = 1.8;
    collider.userData.nodeId = node.id;
    collider.layers.set(2);
    root.add(collider);

    group.add(root);
    disposables.push(pillarMat, ringMat);

    pinAnchors.push({
      node,
      collider,
      labelAnchor: new THREE.Vector3(0, node.category === 'primary' ? 4.35 : 3.35, 0),
      root,
      ringMesh,
      pillarMat,
    });
  });

  const _pktVec = new THREE.Vector3();

  return {
    group,
    pinAnchors,
    update: (elapsed, overlays, activeNodeId, cableCut, isOverCapacity) => {
      alkiGroup.visible = overlays.alki;
      faultGroup.visible = overlays.faults;
      popGroup.visible = overlays.population;
      cablesGroup.visible = overlays.cables;

      // Update pins visibility & highlight active/over-capacity status
      pinAnchors.forEach((p) => {
        const visible = p.node.category !== 'candidate' || overlays.showCandidates;
        p.root.visible = visible;
        if (!visible) return;

        const isActive = p.node.id === activeNodeId;
        const pulse = 1 + Math.sin(elapsed * 2.2 + p.node.lon) * 0.14;
        p.ringMesh.scale.setScalar((isActive ? 1.45 : 1.0) * pulse);

        if (isActive && isOverCapacity) {
          p.pillarMat.color.setHex(0xf59e0b);
          p.pillarMat.emissive.setHex(0xd97706);
        } else if (isActive) {
          p.pillarMat.color.setHex(0x22d3ee);
          p.pillarMat.emissive.setHex(0x06b6d4);
        } else if (p.node.category === 'primary') {
          p.pillarMat.color.setHex(0x2dd4bf);
          p.pillarMat.emissive.setHex(0x14b8a6);
        } else if (p.node.category === 'java-cluster') {
          p.pillarMat.color.setHex(0x38bdf8);
          p.pillarMat.emissive.setHex(0x0284c7);
        } else {
          p.pillarMat.color.setHex(0x94a3b8);
          p.pillarMat.emissive.setHex(0x475569);
        }
      });

      // Animate backbone cables & AI reroute packets
      if (overlays.cables) {
        mapCables.forEach((c, idx) => {
          if (cableCut && c.isPrimary) {
            c.mat.color.setHex(0xef4444);
            c.mat.opacity = 0.55 + Math.sin(elapsed * 6) * 0.25;
            c.packets.forEach((pm) => (pm.visible = false));
          } else if (cableCut && c.isReroute) {
            c.mat.color.setHex(0x34d399);
            c.mat.opacity = 0.95;
            c.packets.forEach((pm, pi) => {
              pm.visible = true;
              pm.material = pktRerouteMat;
              const t = (elapsed * 0.36 + pi * 0.5 + idx * 0.13) % 1;
              c.curve.getPointAt(t, _pktVec);
              pm.position.copy(_pktVec);
            });
          } else {
            c.mat.color.setHex(0x38bdf8);
            c.mat.opacity = 0.68;
            c.packets.forEach((pm, pi) => {
              pm.visible = true;
              pm.material = pktNormalMat;
              const t = (elapsed * 0.2 + pi * 0.5 + idx * 0.17) % 1;
              c.curve.getPointAt(t, _pktVec);
              pm.position.copy(_pktVec);
            });
          }
        });
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
