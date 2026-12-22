import * as THREE from 'three';
import { groundHeightAt, VAULT_CENTER } from './terrain';

export interface VolumetricFxRig {
  group: THREE.Group;
  update: (elapsed: number, delta: number, lockdownFactor: number, recoveryFactor: number) => void;
  dispose: () => void;
}

export function buildVolumetricFx(): VolumetricFxRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Animated Underwater Caustics Overlay across shallow zone & slope
  const causticGeo = new THREE.PlaneGeometry(78, 56, 64, 48);
  causticGeo.rotateX(-Math.PI / 2);
  const cPos = causticGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i) - 18;
    const z = cPos.getZ(i) - 2;
    cPos.setX(i, x);
    cPos.setZ(i, z);
    cPos.setY(i, groundHeightAt(x, z) + 0.14);
  }
  causticGeo.computeVertexNormals();

  const causticMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uTime: { value: 0 },
      uLockdown: { value: 0 },
      uColor: { value: new THREE.Color('#38bdf8') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uLockdown;
      uniform vec3 uColor;
      varying vec3 vWorldPos;

      float causticPattern(vec2 uv, float t) {
        vec2 p1 = uv * 0.55 + vec2(t * 0.18, -t * 0.11);
        vec2 p2 = uv * 0.72 + vec2(-t * 0.14, t * 0.21);
        float a = sin(p1.x * 2.1 + sin(p1.y * 1.9 + t * 0.5));
        float b = cos(p2.y * 2.3 - sin(p2.x * 1.8 - t * 0.4));
        float net = 1.0 - abs(a + b) * 0.5;
        return pow(clamp(net, 0.0, 1.0), 4.0);
      }

      void main() {
        // Stronger in shallow zone (y > -12), fades below water surface & out toward edges
        float depthFade = smoothstep(-15.0, -4.5, vWorldPos.y) * smoothstep(0.05, -0.8, vWorldPos.y);
        float radialFade = 1.0 - smoothstep(22.0, 38.0, length(vWorldPos.xz - vec2(-18.0, -2.0)));
        if (depthFade * radialFade < 0.01) discard;

        float c = causticPattern(vWorldPos.xz, uTime) + 0.5 * causticPattern(vWorldPos.xz * 1.45 + 3.2, -uTime * 0.8);
        float intensity = c * depthFade * radialFade * mix(0.24, 0.06, uLockdown);
        if (intensity < 0.008) discard;
        gl_FragColor = vec4(uColor * (1.0 + c * 0.4), intensity);
      }
    `,
  });
  const causticMesh = new THREE.Mesh(causticGeo, causticMat);
  causticMesh.renderOrder = 2;
  group.add(causticMesh);
  disposables.push(causticGeo, causticMat);

  // 2. Volumetric Sunlit God-Ray Shafts slanting down from the surface
  const rayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uColor: { value: new THREE.Color('#64d2ff') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float vertical = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
        float radial = smoothstep(0.0, 0.45, vUv.x) * (1.0 - smoothstep(0.55, 1.0, vUv.x));
        float shimmer = 0.72 + 0.28 * sin(uTime * 0.6 + vUv.x * 12.0);
        float alpha = vertical * radial * shimmer * 0.095 * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const rayGeo = new THREE.PlaneGeometry(11, 22);
  disposables.push(rayGeo, rayMat);

  const rayPositions: Array<[number, number, number, number]> = [
    [-25, -5.5, -2, 0.22],
    [-16, -6.5, 4, 0.16],
    [-9, -7.2, -7, 0.18],
    [1, -7.8, 1, 0.12],
    [18, -8.5, 2, -0.14],
  ];
  rayPositions.forEach(([rx, ry, rz, rotZ], i) => {
    const r = new THREE.Mesh(rayGeo, rayMat);
    r.position.set(rx, ry, rz);
    r.rotation.z = rotZ;
    r.rotation.y = i * 0.62 + 0.3;
    r.renderOrder = 4;
    group.add(r);
  });

  // 3. Futuristic Deep Vault Holographic Bathymetric Compass & Sonar Sweep Ring
  const compassGroup = new THREE.Group();
  compassGroup.position.set(VAULT_CENTER.x, VAULT_CENTER.y + 0.14, VAULT_CENTER.z);

  // Inner & outer precision hairline rings
  const ring1Geo = new THREE.RingGeometry(16.6, 16.78, 96);
  ring1Geo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  compassGroup.add(new THREE.Mesh(ring1Geo, ringMat));

  const ring2Geo = new THREE.RingGeometry(18.1, 18.22, 96);
  ring2Geo.rotateX(-Math.PI / 2);
  const ring2Mat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  compassGroup.add(new THREE.Mesh(ring2Geo, ring2Mat));

  // 72 Radial azimuth degree ticks (instanced)
  const tickGeo = new THREE.BoxGeometry(0.1, 0.04, 0.72);
  const tickMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const tickCount = 72;
  const ticks = new THREE.InstancedMesh(tickGeo, tickMat, tickCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const r = isMajor ? 17.55 : 17.28;
    dummy.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(isMajor ? 1.8 : 0.85, 1, isMajor ? 1.65 : 0.7);
    dummy.updateMatrix();
    ticks.setMatrixAt(i, dummy.matrix);
  }
  ticks.instanceMatrix.needsUpdate = true;
  ticks.computeBoundingSphere();
  compassGroup.add(ticks);

  // Rotating futuristic sonar sweep wedge
  const sweepGeo = new THREE.CircleGeometry(16.6, 36, 0, Math.PI * 0.24);
  sweepGeo.rotateX(-Math.PI / 2);
  const sweepMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color('#22d3ee') },
      uOpacity: { value: 0.26 },
    },
    vertexShader: `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vLocalPos;
      void main() {
        float ang = atan(-vLocalPos.z, vLocalPos.x);
        float radial = length(vLocalPos.xz) / 16.6;
        float lead = smoothstep(0.0, 0.75, ang);
        float edge = smoothstep(0.1, 0.98, radial);
        float a = lead * edge * uOpacity;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
  const sweepMesh = new THREE.Mesh(sweepGeo, sweepMat);
  sweepMesh.position.y = 0.08;
  compassGroup.add(sweepMesh);

  // Subtle vertical translucent sonar beacon ring rising & fading periodically
  const pingGeo = new THREE.RingGeometry(15.2, 15.6, 64);
  pingGeo.rotateX(-Math.PI / 2);
  const pingMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pingRing = new THREE.Mesh(pingGeo, pingMat);
  compassGroup.add(pingRing);

  group.add(compassGroup);
  disposables.push(ring1Geo, ringMat, ring2Geo, ring2Mat, tickGeo, tickMat, sweepGeo, sweepMat, pingGeo, pingMat);

  // 4. Deep-Basin Bubble / Hydrothermal Vent Plumes near eastern rim
  const bubbleCount = 90;
  const bPos = new Float32Array(bubbleCount * 3);
  const bSpeed = new Float32Array(bubbleCount);
  const bOrigin: Array<[number, number, number]> = [
    [38, groundHeightAt(38, -11), -11],
    [36, groundHeightAt(36, 15), 15],
  ];
  for (let i = 0; i < bubbleCount; i++) {
    const vent = bOrigin[i % bOrigin.length];
    bPos[i * 3] = vent[0] + (Math.random() - 0.5) * 1.4;
    bPos[i * 3 + 1] = vent[1] + Math.random() * 14;
    bPos[i * 3 + 2] = vent[2] + (Math.random() - 0.5) * 1.4;
    bSpeed[i] = 1.2 + Math.random() * 1.5;
  }
  const bubbleGeo = new THREE.BufferGeometry();
  bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  const bubbleMat = new THREE.PointsMaterial({
    color: 0x7dd3fc,
    size: 0.28,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bubbles = new THREE.Points(bubbleGeo, bubbleMat);
  group.add(bubbles);

  // Small rocky volcanic vent chimneys
  const chimneyGeo = new THREE.ConeGeometry(1.15, 2.2, 7);
  const chimneyMat = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.94, metalness: 0.1 });
  bOrigin.forEach(([vx, vy, vz]) => {
    const ch = new THREE.Mesh(chimneyGeo, chimneyMat);
    ch.position.set(vx, vy + 0.9, vz);
    group.add(ch);
  });
  disposables.push(bubbleGeo, bubbleMat, chimneyGeo, chimneyMat);

  // 5. Bioluminescent ambient plankton motes near the deep vault
  const bioCount = 140;
  const bioPos = new Float32Array(bioCount * 3);
  for (let i = 0; i < bioCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 6 + Math.random() * 24;
    bioPos[i * 3] = VAULT_CENTER.x + Math.cos(a) * rad;
    bioPos[i * 3 + 1] = VAULT_CENTER.y + 1.2 + Math.random() * 11.5;
    bioPos[i * 3 + 2] = VAULT_CENTER.z + Math.sin(a) * rad;
  }
  const bioGeo = new THREE.BufferGeometry();
  bioGeo.setAttribute('position', new THREE.BufferAttribute(bioPos, 3));
  const bioMat = new THREE.PointsMaterial({
    color: 0x2dd4bf,
    size: 0.24,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bioPoints = new THREE.Points(bioGeo, bioMat);
  group.add(bioPoints);
  disposables.push(bioGeo, bioMat);

  // 6. Vertical Depth Scale Ruler (0 m surface -> thermocline -> seabed depth X m)
  const rulerX = VAULT_CENTER.x + 19.5;
  const rulerZ = VAULT_CENTER.z - 10;
  const rulerLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(rulerX, 0, rulerZ),
    new THREE.Vector3(rulerX, VAULT_CENTER.y, rulerZ),
  ]);
  const rulerLineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 });
  group.add(new THREE.Line(rulerLineGeo, rulerLineMat));

  const rulerTickGeo = new THREE.BoxGeometry(1.4, 0.09, 0.09);
  const rulerTickMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.78 });
  [0, -4.6, -9.5, -14.0, -18.4].forEach((ty, i) => {
    const tk = new THREE.Mesh(rulerTickGeo, rulerTickMat);
    tk.position.set(rulerX - 0.55, ty, rulerZ);
    if (i === 2) tk.scale.x = 1.65; // thermocline mark
    group.add(tk);
  });
  disposables.push(rulerLineGeo, rulerLineMat, rulerTickGeo, rulerTickMat);

  const _cCyan = new THREE.Color(0x22d3ee);
  const _cAmber = new THREE.Color(0xf59e0b);
  const _cRed = new THREE.Color(0xef4444);
  const _cTmp = new THREE.Color();

  return {
    group,
    update: (elapsed: number, delta: number, lockdownFactor: number, recoveryFactor: number) => {
      causticMat.uniforms.uTime.value = elapsed;
      causticMat.uniforms.uLockdown.value = lockdownFactor;

      rayMat.uniforms.uTime.value = elapsed;
      rayMat.uniforms.uIntensity.value = THREE.MathUtils.lerp(1.0, 0.22, lockdownFactor);

      // Tint compass & sonar sweep to match system mode
      _cTmp.copy(_cCyan);
      if (recoveryFactor > 0.01) _cTmp.lerp(_cAmber, recoveryFactor);
      if (lockdownFactor > 0.01) _cTmp.lerp(_cRed, lockdownFactor);

      ringMat.color.copy(_cTmp);
      ring2Mat.color.copy(_cTmp);
      tickMat.color.copy(_cTmp);
      sweepMat.uniforms.uColor.value.copy(_cTmp);
      pingMat.color.copy(_cTmp);

      // Rotate sonar sweep arc smoothly (slow passive mode in Lockdown)
      const sweepSpeed = THREE.MathUtils.lerp(0.65, 0.14, lockdownFactor);
      sweepMesh.rotation.y = elapsed * sweepSpeed;
      sweepMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(0.28, 0.1, lockdownFactor);

      // Rising subtle pulse ring around vault
      const pingPhase = (elapsed * 0.34) % 1;
      pingRing.position.y = 0.15 + pingPhase * 9.5;
      pingRing.scale.setScalar(1.0 + pingPhase * 0.14);
      pingMat.opacity = (1 - pingPhase) * THREE.MathUtils.lerp(0.32, 0.08, lockdownFactor);

      // Animate rising bubble vent plumes
      const posAttr = bubbleGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < bubbleCount; i++) {
        const vent = bOrigin[i % bOrigin.length];
        let y = posAttr.getY(i) + bSpeed[i] * delta;
        if (y > vent[1] + 15) {
          y = vent[1] + 0.5;
          posAttr.setX(i, vent[0] + (Math.random() - 0.5) * 1.2);
          posAttr.setZ(i, vent[2] + (Math.random() - 0.5) * 1.2);
        } else {
          posAttr.setX(i, posAttr.getX(i) + Math.sin(elapsed * 1.5 + i) * 0.008);
        }
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;

      // Gentle bioluminescent plankton swirl
      bioPoints.rotation.y = Math.sin(elapsed * 0.08) * 0.08;
      bioMat.opacity = THREE.MathUtils.lerp(0.54, 0.25, lockdownFactor);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
