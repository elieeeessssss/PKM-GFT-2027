import * as THREE from 'three';
import {
  groundHeightAt,
  LEO_BUOY_ANCHOR,
  SHALLOW_HUB_POS,
  THERMOCLINE_Y,
  VAULT_CENTER,
} from './terrain';
import type { InteractiveTarget } from './builders';

export interface SubseaCommsRig {
  group: THREE.Group;
  leoBuoyGroup: THREE.Group;
  update: (
    elapsed: number,
    delta: number,
    cableCut: boolean,
    lockdownFactor: number,
    leoVisible: boolean,
    uwocEnabled: boolean,
    acousticEnabled: boolean,
    miVlfEnabled: boolean,
    patrolAuvWorldPos: THREE.Vector3,
    microRovWorldPos: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

interface CableEdge {
  id: string;
  curve: THREE.CatmullRomCurve3;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  isPrimaryTrunk: boolean;
  isReroutePath: boolean;
}

function makeSeafloorCurve(pointsXZ: Array<[number, number]>, heightOffset = 0.24): THREE.CatmullRomCurve3 {
  const pts = pointsXZ.map(([x, z]) => new THREE.Vector3(x, groundHeightAt(x, z) + heightOffset, z));
  return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);
}

export function buildSubseaComms(
  interactiveTargets: InteractiveTarget[],
): SubseaCommsRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const nodeBodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.34 });
  const nodeCapMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.0,
    roughness: 0.24,
    metalness: 0.25,
  });
  const nodeAlertMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.4,
    roughness: 0.24,
  });
  const nodeRerouteMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x059669,
    emissiveIntensity: 1.4,
    roughness: 0.24,
  });
  const cutMarkerMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.92 });
  const packetNormalMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const packetRerouteMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });

  disposables.push(
    nodeBodyMat, nodeCapMat, nodeAlertMat, nodeRerouteMat,
    cutMarkerMat, packetNormalMat, packetRerouteMat,
  );

  // =========================================================================
  // 1. WET-MATE JUNCTION NODES
  // =========================================================================
  const junctionCoords: Array<[string, number, number]> = [
    ['J_SH', SHALLOW_HUB_POS.x + 2, SHALLOW_HUB_POS.z + 2],
    ['J_N1', -8, -9],
    ['J_N2', 6, -12],
    ['J_S1', -9, 10],
    ['J_S2', 6, 15],
    ['J_VN', VAULT_CENTER.x, VAULT_CENTER.z - 15],
    ['J_VE', VAULT_CENTER.x + 15.5, VAULT_CENTER.z],
    ['J_VS', VAULT_CENTER.x, VAULT_CENTER.z + 15.5],
    ['J_VW', VAULT_CENTER.x - 14.5, VAULT_CENTER.z],
  ];

  const jBaseGeo = new THREE.CylinderGeometry(0.88, 1.12, 0.44, 8);
  const jCoreGeo = new THREE.CylinderGeometry(0.46, 0.54, 0.9, 12);
  const jRingGeo = new THREE.TorusGeometry(0.58, 0.09, 8, 20);
  jRingGeo.rotateX(Math.PI / 2);
  disposables.push(jBaseGeo, jCoreGeo, jRingGeo);

  const nodeMap: Record<string, [number, number]> = {};
  const junctionRings: Record<string, THREE.Mesh> = {};
  junctionCoords.forEach(([id, x, z]) => {
    nodeMap[id] = [x, z];
    const gy = groundHeightAt(x, z);
    const jg = new THREE.Group();
    jg.position.set(x, gy, z);
    const base = new THREE.Mesh(jBaseGeo, nodeBodyMat);
    base.position.y = 0.22;
    jg.add(base);
    const core = new THREE.Mesh(jCoreGeo, nodeBodyMat);
    core.position.y = 0.75;
    jg.add(core);
    const ring = new THREE.Mesh(jRingGeo, nodeCapMat);
    ring.position.y = 1.15;
    jg.add(ring);
    junctionRings[id] = ring;
    group.add(jg);
  });

  // =========================================================================
  // 2. RING / MESH FIBER-OPTIC CABLES
  // =========================================================================
  const cableEdges: CableEdge[] = [];
  const edgeDefs: Array<{
    id: string;
    pts: Array<[number, number]>;
    isPrimaryTrunk?: boolean;
    isReroutePath?: boolean;
  }> = [
    {
      id: 'primary-north',
      pts: [nodeMap['J_SH'], [-13, -7], nodeMap['J_N1'], [-1, -10.5], nodeMap['J_N2'], [13, -12.5], nodeMap['J_VN']],
      isPrimaryTrunk: true,
    },
    {
      id: 'reroute-south',
      pts: [nodeMap['J_SH'], [-15, 5], nodeMap['J_S1'], [-1, 13], nodeMap['J_S2'], [13, 16.5], nodeMap['J_VS']],
      isReroutePath: true,
    },
    { id: 'cross-west', pts: [nodeMap['J_N1'], [-6, 1], nodeMap['J_S1']] },
    { id: 'feed-nw', pts: [nodeMap['J_N2'], [5.8, -5], nodeMap['J_VW']] },
    { id: 'ring-nw', pts: [nodeMap['J_VN'], [10, -8], nodeMap['J_VW']] },
    { id: 'ring-sw', pts: [nodeMap['J_VW'], [10, 12], nodeMap['J_VS']], isReroutePath: true },
    { id: 'ring-se', pts: [nodeMap['J_VS'], [31, 12.5], nodeMap['J_VE']] },
    { id: 'ring-ne', pts: [nodeMap['J_VE'], [31, -8.5], nodeMap['J_VN']] },
    { id: 'spur-hub-w', pts: [nodeMap['J_VW'], [VAULT_CENTER.x - 3.2, VAULT_CENTER.z]], isReroutePath: true },
    { id: 'spur-hub-n', pts: [nodeMap['J_VN'], [VAULT_CENTER.x, VAULT_CENTER.z - 3.2]], isPrimaryTrunk: true },
  ];

  edgeDefs.forEach((def) => {
    const curve = makeSeafloorCurve(def.pts, 0.26);
    const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.13, 8, false);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.8,
      roughness: 0.32,
      metalness: 0.28,
    });
    const mesh = new THREE.Mesh(tubeGeo, mat);
    group.add(mesh);
    disposables.push(tubeGeo, mat);
    cableEdges.push({
      id: def.id,
      curve,
      mesh,
      material: mat,
      isPrimaryTrunk: Boolean(def.isPrimaryTrunk),
      isReroutePath: Boolean(def.isReroutePath),
    });
  });

  // Severed cable fracture marker
  const primaryEdge = cableEdges.find((e) => e.id === 'primary-north')!;
  const cutPoint = primaryEdge.curve.getPoint(0.45);
  const cutGroup = new THREE.Group();
  cutGroup.position.copy(cutPoint);
  const cutSphereGeo = new THREE.OctahedronGeometry(0.68, 0);
  const cutSphere = new THREE.Mesh(cutSphereGeo, cutMarkerMat);
  cutGroup.add(cutSphere);
  const cutRingGeo = new THREE.TorusGeometry(1.25, 0.085, 8, 24);
  cutRingGeo.rotateX(Math.PI / 2);
  const cutRing = new THREE.Mesh(cutRingGeo, cutMarkerMat);
  cutGroup.add(cutRing);
  cutGroup.visible = false;
  group.add(cutGroup);
  disposables.push(cutSphereGeo, cutRingGeo);

  // Animated data packets
  const packetGeo = new THREE.SphereGeometry(0.3, 10, 8);
  disposables.push(packetGeo);
  interface Packet {
    mesh: THREE.Mesh;
    edge: CableEdge;
    offset: number;
    speed: number;
  }
  const packets: Packet[] = [];
  cableEdges.forEach((edge, idx) => {
    const count = edge.isReroutePath || edge.isPrimaryTrunk ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(packetGeo, packetNormalMat);
      group.add(m);
      packets.push({
        mesh: m,
        edge,
        offset: (i / count + idx * 0.13) % 1,
        speed: edge.isReroutePath ? 0.25 : 0.18,
      });
    }
  });

  // =========================================================================
  // 3. TETHERED MID-WATER OPTICAL/ACOUSTIC RELAY SPHERES
  // =========================================================================
  const relayPositions: Array<[number, number, number]> = [
    [-7, -5.2, -1],
    [2.5, -7.2, 4.5],
    [9.5, -9.8, -1.5],
  ];
  const relaySphereGeo = new THREE.OctahedronGeometry(0.55, 1);
  const relayRingGeo = new THREE.TorusGeometry(0.88, 0.05, 8, 20);
  const relayLineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.36 });
  const relayNodes: THREE.Group[] = [];
  disposables.push(relaySphereGeo, relayRingGeo, relayLineMat);

  relayPositions.forEach(([rx, ry, rz]) => {
    const rg = new THREE.Group();
    rg.position.set(rx, ry, rz);
    rg.add(new THREE.Mesh(relaySphereGeo, nodeBodyMat));
    const rr = new THREE.Mesh(relayRingGeo, nodeCapMat);
    rr.rotation.x = Math.PI / 2;
    rg.add(rr);
    relayNodes.push(rg);
    group.add(rg);

    const gy = groundHeightAt(rx, rz);
    const lGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(rx, gy, rz),
      new THREE.Vector3(rx, ry - 0.5, rz),
    ]);
    group.add(new THREE.Line(lGeo, relayLineMat));
    disposables.push(lGeo);
  });

  // =========================================================================
  // 4. SHORT-RANGE UWOC (450–520 nm) OPTICAL BEAMS
  // =========================================================================
  const uwocMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const uwocFallbackMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(uwocMat, uwocFallbackMat);

  function createBeamCone(radiusBottom: number, mat: THREE.Material): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(0.08, radiusBottom, 1, 16, 1, true);
    geo.translate(0, -0.5, 0);
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 5;
    disposables.push(geo);
    return mesh;
  }

  const hubBeaconWorld = new THREE.Vector3(VAULT_CENTER.x, VAULT_CENTER.y + 8.2, VAULT_CENTER.z);
  const unit1OpticalWorld = new THREE.Vector3(VAULT_CENTER.x - 7.5, VAULT_CENTER.y + 4.5, VAULT_CENTER.z + 7.5);
  const shallowOptWorld = new THREE.Vector3(SHALLOW_HUB_POS.x + 2, -2.2, SHALLOW_HUB_POS.z + 1);

  const auvBeam = createBeamCone(0.85, uwocMat);
  group.add(auvBeam);

  const rovBeam = createBeamCone(0.5, uwocMat);
  group.add(rovBeam);

  const tsunaBeam = createBeamCone(0.65, uwocMat);
  tsunaBeam.position.copy(unit1OpticalWorld);
  tsunaBeam.lookAt(hubBeaconWorld);
  tsunaBeam.scale.set(1, 1, unit1OpticalWorld.distanceTo(hubBeaconWorld));
  group.add(tsunaBeam);

  // Mid-water UWOC relay fallback chain (lights bright emerald when cable cut!)
  const relayBeams: THREE.Mesh[] = [];
  const chainPts = [
    shallowOptWorld,
    new THREE.Vector3(...relayPositions[0]),
    new THREE.Vector3(...relayPositions[1]),
    new THREE.Vector3(...relayPositions[2]),
    hubBeaconWorld,
  ];
  for (let i = 0; i < chainPts.length - 1; i++) {
    const b = createBeamCone(0.45, uwocMat);
    b.position.copy(chainPts[i]);
    b.lookAt(chainPts[i + 1]);
    b.scale.set(1, 1, chainPts[i].distanceTo(chainPts[i + 1]));
    group.add(b);
    relayBeams.push(b);
  }

  // Acoustic telemetry arcs
  const arcs: THREE.Mesh[] = [];
  const arcGeo = new THREE.TorusGeometry(1, 0.036, 8, 42, Math.PI * 0.72);
  arcGeo.rotateZ(Math.PI * 0.14);
  disposables.push(arcGeo);
  for (let i = 0; i < 4; i++) {
    const aMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const arc = new THREE.Mesh(arcGeo, aMat);
    arc.position.copy(hubBeaconWorld);
    arc.lookAt(SHALLOW_HUB_POS.x, 0, SHALLOW_HUB_POS.z);
    group.add(arc);
    arcs.push(arc);
    disposables.push(aMat);
  }

  // MI / VLF-ELF low-frequency magnetic induction rings
  const miGroup = new THREE.Group();
  miGroup.position.set(VAULT_CENTER.x, VAULT_CENTER.y + 4.0, VAULT_CENTER.z);
  const miRings: THREE.Mesh[] = [];
  const miGeo = new THREE.TorusGeometry(1, 0.055, 8, 48);
  miGeo.rotateX(Math.PI / 2);
  disposables.push(miGeo);
  for (let i = 0; i < 3; i++) {
    const mMat = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mr = new THREE.Mesh(miGeo, mMat);
    miGroup.add(mr);
    miRings.push(mr);
    disposables.push(mMat);
  }
  group.add(miGroup);

  // =========================================================================
  // 5. RETRACTABLE LEO POP-UP BUOY + ANIMATED LEO SATELLITE ORBITAL PASS
  // =========================================================================
  const leoBuoyGroup = new THREE.Group();
  const leoAnchorY = groundHeightAt(LEO_BUOY_ANCHOR.x, LEO_BUOY_ANCHOR.z);

  const buoyBodyGroup = new THREE.Group();
  buoyBodyGroup.position.set(LEO_BUOY_ANCHOR.x, 0, LEO_BUOY_ANCHOR.z);

  const sparGeo = new THREE.CylinderGeometry(0.44, 0.54, 2.55, 16);
  const sparMat = new THREE.MeshStandardMaterial({ color: 0xe6ab32, metalness: 0.34, roughness: 0.42 });
  const spar = new THREE.Mesh(sparGeo, sparMat);
  spar.position.y = -0.35;
  buoyBodyGroup.add(spar);

  const collarGeo = new THREE.TorusGeometry(0.58, 0.1, 8, 20);
  collarGeo.rotateX(Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, nodeBodyMat);
  collar.position.y = 0.25;
  buoyBodyGroup.add(collar);

  const dishMastGeo = new THREE.CylinderGeometry(0.06, 0.08, 1.9, 8);
  const dishMast = new THREE.Mesh(dishMastGeo, nodeBodyMat);
  dishMast.position.y = 1.65;
  buoyBodyGroup.add(dishMast);

  const dishGeo = new THREE.SphereGeometry(0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.26 });
  const dish = new THREE.Mesh(dishGeo, dishMat);
  dish.position.y = 2.62;
  dish.rotation.x = Math.PI;
  buoyBodyGroup.add(dish);

  const leoBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const leoBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), leoBeaconMat);
  leoBeacon.position.y = 3.0;
  buoyBodyGroup.add(leoBeacon);

  leoBuoyGroup.add(buoyBodyGroup);

  // Tether line
  const tetherGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(LEO_BUOY_ANCHOR.x, leoAnchorY, LEO_BUOY_ANCHOR.z),
    new THREE.Vector3(LEO_BUOY_ANCHOR.x, 0, LEO_BUOY_ANCHOR.z),
  ]);
  const tetherMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.72 });
  leoBuoyGroup.add(new THREE.Line(tetherGeo, tetherMat));

  // LEO Satellite orbital arc + passing satellite craft above the ocean
  const orbitCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-42, 13.5, -18),
    new THREE.Vector3(-12, 19.5, -11),
    new THREE.Vector3(14, 20.5, -7),
    new THREE.Vector3(44, 14.5, -2),
  ]);
  const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitCurve.getPoints(64));
  const orbitMat = new THREE.LineDashedMaterial({
    color: 0x38bdf8,
    dashSize: 1.6,
    gapSize: 1.0,
    transparent: true,
    opacity: 0.45,
  });
  const orbitLine = new THREE.Line(orbitGeo, orbitMat);
  orbitLine.computeLineDistances();
  leoBuoyGroup.add(orbitLine);

  const satGroup = new THREE.Group();
  const satBusGeo = new THREE.BoxGeometry(0.95, 0.7, 0.7);
  satGroup.add(new THREE.Mesh(satBusGeo, dishMat));
  const satPanelGeo = new THREE.BoxGeometry(3.6, 0.06, 0.95);
  const satPanelMat = new THREE.MeshStandardMaterial({
    color: 0x0c4a6e,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    metalness: 0.65,
    roughness: 0.2,
  });
  const satPanels = new THREE.Mesh(satPanelGeo, satPanelMat);
  satGroup.add(satPanels);
  leoBuoyGroup.add(satGroup);

  // Live laser uplink line locking LEO buoy antenna -> passing LEO satellite
  const linkGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(LEO_BUOY_ANCHOR.x, 3, LEO_BUOY_ANCHOR.z),
    new THREE.Vector3(0, 19, -9),
  ]);
  const linkMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 });
  const uplinkLine = new THREE.Line(linkGeo, linkMat);
  leoBuoyGroup.add(uplinkLine);

  // Interactive collider for LEO buoy
  const bColGeo = new THREE.BoxGeometry(2.6, 4.8, 2.6);
  const bColMat = new THREE.MeshBasicMaterial({ visible: false });
  const bCol = new THREE.Mesh(bColGeo, bColMat);
  bCol.position.y = 0.8;
  bCol.userData.moduleId = 'leo-buoy';
  bCol.layers.set(1);
  buoyBodyGroup.add(bCol);

  interactiveTargets.push({
    moduleId: 'leo-buoy',
    root: buoyBodyGroup,
    collider: bCol,
    labelAnchor: new THREE.Vector3(0, 3.8, 0),
    emissiveMaterials: [leoBeaconMat],
  });

  disposables.push(
    sparGeo, sparMat, collarGeo, dishMastGeo, dishGeo, dishMat, leoBeaconMat, leoBeacon.geometry,
    tetherGeo, tetherMat, orbitGeo, orbitMat, satBusGeo, satPanelGeo, satPanelMat,
    linkGeo, linkMat, bColGeo, bColMat,
  );

  const _tmpVec = new THREE.Vector3();
  const _satPos = new THREE.Vector3();
  let currentBuoyY = 0;

  return {
    group,
    leoBuoyGroup,
    update: (
      elapsed: number,
      delta: number,
      cableCut: boolean,
      lockdownFactor: number,
      leoVisible: boolean,
      uwocEnabled: boolean,
      acousticEnabled: boolean,
      miVlfEnabled: boolean,
      patrolAuvWorldPos: THREE.Vector3,
      microRovWorldPos: THREE.Vector3,
    ) => {
      cutGroup.visible = cableCut;
      if (cableCut) {
        cutSphere.rotation.y = elapsed * 2.5;
        cutRing.scale.setScalar(0.9 + Math.sin(elapsed * 6.5) * 0.25);
      }

      // Highlight affected wet-mate nodes on cable cut
      junctionRings['J_N1'].material = cableCut ? nodeAlertMat : nodeCapMat;
      junctionRings['J_N2'].material = cableCut ? nodeAlertMat : nodeCapMat;
      junctionRings['J_S1'].material = cableCut ? nodeRerouteMat : nodeCapMat;
      junctionRings['J_S2'].material = cableCut ? nodeRerouteMat : nodeCapMat;

      cableEdges.forEach((edge) => {
        if (cableCut && edge.isPrimaryTrunk) {
          edge.material.color.setHex(0xef4444);
          edge.material.emissive.setHex(0x991b1b);
          edge.material.emissiveIntensity = 0.4 + Math.sin(elapsed * 6) * 0.22;
        } else if (cableCut && edge.isReroutePath) {
          edge.material.color.setHex(0x34d399);
          edge.material.emissive.setHex(0x059669);
          edge.material.emissiveIntensity = 1.35 + Math.sin(elapsed * 4) * 0.28;
        } else {
          edge.material.color.setHex(0x0ea5e9);
          edge.material.emissive.setHex(0x0284c7);
          edge.material.emissiveIntensity = THREE.MathUtils.lerp(0.82, 0.35, lockdownFactor);
        }
      });

      packets.forEach((p) => {
        if (cableCut && p.edge.isPrimaryTrunk) {
          p.mesh.visible = false;
          return;
        }
        p.mesh.visible = true;
        const speedMul = cableCut && p.edge.isReroutePath ? 1.95 : 1.0;
        const t = (p.offset + elapsed * p.speed * speedMul) % 1;
        p.edge.curve.getPointAt(t, _tmpVec);
        p.mesh.position.copy(_tmpVec);
        p.mesh.material = cableCut && p.edge.isReroutePath ? packetRerouteMat : packetNormalMat;
        p.mesh.scale.setScalar(cableCut && p.edge.isReroutePath ? 1.35 : 1.0);
      });

      // Gentle bobbing on mid-water relay spheres
      relayNodes.forEach((rn, i) => {
        rn.rotation.y = elapsed * (0.4 + i * 0.12);
        rn.position.y = relayPositions[i][1] + Math.sin(elapsed * 1.1 + i) * 0.24;
      });

      // UWOC beam visibility & updates
      auvBeam.visible = uwocEnabled;
      rovBeam.visible = uwocEnabled;
      tsunaBeam.visible = uwocEnabled;
      if (uwocEnabled) {
        auvBeam.position.copy(patrolAuvWorldPos);
        auvBeam.lookAt(hubBeaconWorld);
        auvBeam.scale.set(1, 1, patrolAuvWorldPos.distanceTo(hubBeaconWorld));

        rovBeam.position.copy(microRovWorldPos);
        rovBeam.lookAt(shallowOptWorld);
        rovBeam.scale.set(1, 1, microRovWorldPos.distanceTo(shallowOptWorld));
      }

      uwocMat.opacity = THREE.MathUtils.lerp(0.2, 0.05, lockdownFactor);
      uwocFallbackMat.opacity = THREE.MathUtils.lerp(0.32, 0.1, lockdownFactor);

      relayBeams.forEach((rb) => {
        rb.visible = uwocEnabled;
        rb.material = cableCut ? uwocFallbackMat : uwocMat;
      });

      // Acoustic telemetry arcs
      arcs.forEach((arc, i) => {
        arc.visible = acousticEnabled;
        if (!acousticEnabled) return;
        const phase = (elapsed * 0.38 + i * 0.25) % 1;
        arc.scale.setScalar(1.8 + phase * 18.5);
        (arc.material as THREE.MeshBasicMaterial).opacity =
          (1 - phase) * THREE.MathUtils.lerp(0.4, 0.05, lockdownFactor);
      });

      // MI / VLF-ELF magnetic induction rings
      miGroup.visible = miVlfEnabled;
      if (miVlfEnabled) {
        miRings.forEach((mr, i) => {
          const phase = (elapsed * 0.24 + i * 0.33) % 1;
          mr.scale.setScalar(3.5 + phase * 17.5);
          (mr.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.42;
        });
      }

      // Retract LEO Pop-Up Buoy beneath thermocline during Lockdown
      const targetBuoyY = leoVisible
        ? THREE.MathUtils.lerp(Math.sin(elapsed * 1.4) * 0.14, THERMOCLINE_Y - 2.6, lockdownFactor)
        : leoAnchorY + 1.0;
      currentBuoyY = THREE.MathUtils.damp(currentBuoyY, targetBuoyY, 3.2, Math.min(delta, 0.1));
      buoyBodyGroup.position.y = currentBuoyY;

      const tetherPos = tetherGeo.attributes.position as THREE.BufferAttribute;
      tetherPos.setY(1, currentBuoyY - 1.2);
      tetherPos.needsUpdate = true;

      // Animate passing LEO satellite along orbital arc
      const satT = (elapsed * 0.075) % 1;
      orbitCurve.getPointAt(satT, _satPos);
      satGroup.position.copy(_satPos);
      satGroup.lookAt(LEO_BUOY_ANCHOR.x, 0, LEO_BUOY_ANCHOR.z);

      const atSurface = currentBuoyY > -1.2;
      uplinkLine.visible = leoVisible && atSurface;
      leoBeaconMat.emissiveIntensity = atSurface ? 1.65 : 0.25;
      if (uplinkLine.visible) {
        const lp = linkGeo.attributes.position as THREE.BufferAttribute;
        lp.setXYZ(0, LEO_BUOY_ANCHOR.x, currentBuoyY + 3.0, LEO_BUOY_ANCHOR.z);
        lp.setXYZ(1, _satPos.x, _satPos.y, _satPos.z);
        lp.needsUpdate = true;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
