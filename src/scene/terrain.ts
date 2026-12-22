import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export const WATER_LEVEL = 0;
export const THERMOCLINE_Y = -9.5;
export const VAULT_CENTER = new THREE.Vector3(20, -18.4, 2);
export const SHALLOW_HUB_POS = new THREE.Vector3(-22, 0, -4);
export const HELIPAD_POS = new THREE.Vector3(-10.5, 0.25, -13.5);
export const LEO_BUOY_ANCHOR = new THREE.Vector3(2, 0, -9);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic bathymetry height function shared by terrain mesh, props, legs, and cables
 * so every asset sits flush on the seafloor with zero floating or clipping.
 */
export function groundHeightAt(x: number, z: number): number {
  // Continental slope from shallow western shelf (x < -10) down to deep eastern basin (x > 8)
  const slopeT = smoothstep(-10, 9.5, x + Math.sin(z * 0.06) * 2.5);
  let y = THREE.MathUtils.lerp(-3.8, -18.4, slopeT);

  // Coastal sand/rock islet on far northwest corner for mangroves
  const dxI = x - -38.5;
  const dzI = z - -16.5;
  const distI = Math.sqrt(dxI * dxI + dzI * dzI * 1.15);
  const islet = smoothstep(14.5, 4.2, distI);
  y += islet * 5.6;

  // Shallow coral reef ridge south of Shallow Hub
  const dxR = x - -27;
  const dzR = z - 8.5;
  const distR = Math.sqrt(dxR * dxR * 0.75 + dzR * dzR * 1.3);
  y += smoothstep(11, 2.5, distR) * 1.6;

  // Subtle organic ocean ridges & trenches (suppressed inside Deep Vault pad so hub/units sit level)
  const dxV = x - VAULT_CENTER.x;
  const dzV = z - VAULT_CENTER.z;
  const distV = Math.sqrt(dxV * dxV + dzV * dzV);
  const padFlatten = smoothstep(16.5, 25, distV);

  const ripple =
    Math.sin(x * 0.08 + z * 0.05) * 0.65 +
    Math.cos(x * 0.14 - z * 0.11) * 0.38 +
    Math.sin(x * 0.25 + z * 0.22) * 0.14;

  // Surrounding distant basin rim rises softly so horizon looks natural
  const rimDist = Math.sqrt(x * x * 0.7 + z * z * 1.1);
  const outerRim = smoothstep(52, 85, rimDist) * 3.8;

  y += ripple * (0.25 + 0.75 * padFlatten) + outerRim * (slopeT * 0.8 + 0.2);

  // Level the Deep Vault saddle cleanly at y = -18.4
  if (distV < 18.5) {
    const flatT = smoothstep(18.5, 13.5, distV);
    y = THREE.MathUtils.lerp(y, -18.4, flatT);
  }

  return y;
}

export interface EnvironmentRig {
  group: THREE.Group;
  bathymetryGroup: THREE.Group;
  waterMesh: THREE.Mesh;
  thermoclineGroup: THREE.Group;
  update: (elapsed: number, lockdownFactor: number) => void;
  dispose: () => void;
}

export function buildMarineEnvironment(
  textures: ProceduralTextureSet,
): EnvironmentRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Extended bathymetric seabed terrain
  const segX = 128;
  const segZ = 96;
  const terrainGeo = new THREE.PlaneGeometry(180, 140, segX, segZ);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color('#6b7b6c');
  const cCoastal = new THREE.Color('#445b58');
  const cReef = new THREE.Color('#35565e');
  const cSlope = new THREE.Color('#223447');
  const cAbyss = new THREE.Color('#132030');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    if (y > -0.3) {
      tmpColor.lerpColors(cCoastal, cSand, smoothstep(-0.3, 1.4, y));
    } else if (y > -5.5) {
      tmpColor.lerpColors(cReef, cCoastal, smoothstep(-5.5, -0.3, y));
    } else if (y > -14) {
      tmpColor.lerpColors(cSlope, cReef, smoothstep(-14, -5.5, y));
    } else {
      tmpColor.lerpColors(cAbyss, cSlope, smoothstep(-19.2, -14, y));
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.seabedAlbedo,
    roughness: 0.94,
    metalness: 0.04,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // 2. Bathymetric contour overlay + thermocline layer (toggleable group)
  const bathymetryGroup = new THREE.Group();

  const contourGeo = terrainGeo.clone();
  contourGeo.translate(0, 0.08, 0);
  const contourMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      uColorMinor: { value: new THREE.Color('#38bdf8') },
      uColorMajor: { value: new THREE.Color('#7dd3fc') },
      uOpacity: { value: 0.62 },
    },
    vertexShader: `
      varying float vHeight;
      varying vec2 vWorldXZ;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vHeight = wp.y;
        vWorldXZ = wp.xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorMinor;
      uniform vec3 uColorMajor;
      uniform float uOpacity;
      varying float vHeight;
      varying vec2 vWorldXZ;
      void main() {
        // Fade near outer terrain edges
        float edgeFade = 1.0 - smoothstep(42.0, 74.0, length(vWorldXZ * vec2(0.82, 1.05)));
        if (edgeFade <= 0.01) discard;

        // Crisp iso-depth lines every 1.5m (major every 6m)
        float minorStep = abs(fract(vHeight / 1.5 + 0.5) - 0.5);
        float majorStep = abs(fract(vHeight / 6.0 + 0.5) - 0.5);
        float minorLine = 1.0 - smoothstep(0.0, 0.045, minorStep);
        float majorLine = 1.0 - smoothstep(0.0, 0.06, majorStep);

        // Subtle Cartesian survey grid
        float gx = abs(fract(vWorldXZ.x / 10.0 + 0.5) - 0.5);
        float gz = abs(fract(vWorldXZ.y / 10.0 + 0.5) - 0.5);
        float grid = (1.0 - smoothstep(0.0, 0.012, min(gx, gz))) * 0.22;

        float alpha = clamp(minorLine * 0.32 + majorLine * 0.72 + grid, 0.0, 1.0) * uOpacity * edgeFade;
        if (alpha < 0.02) discard;

        vec3 col = mix(uColorMinor, uColorMajor, majorLine);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const contourMesh = new THREE.Mesh(contourGeo, contourMat);
  contourMesh.renderOrder = 1;
  bathymetryGroup.add(contourMesh);
  disposables.push(contourGeo, contourMat);

  // Thermocline stratified layer indicator at Y = THERMOCLINE_Y
  const thermoclineGroup = new THREE.Group();
  thermoclineGroup.position.set(16, THERMOCLINE_Y, 0);

  const thermoGeo = new THREE.PlaneGeometry(76, 62, 1, 1);
  thermoGeo.rotateX(-Math.PI / 2);
  const thermoMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#22d3ee') },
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
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 edge = abs(vUv - 0.5) * 2.0;
        float box = max(edge.x, edge.y);
        float border = smoothstep(0.955, 0.992, box);
        float fade = 1.0 - smoothstep(0.84, 1.0, box);

        float scanX = 1.0 - smoothstep(0.0, 0.018, abs(fract(vUv.x * 12.0) - 0.5));
        float scanY = 1.0 - smoothstep(0.0, 0.018, abs(fract(vUv.y * 10.0) - 0.5));
        float wave = 0.045 + 0.025 * sin(vUv.x * 18.0 + uTime * 0.8) * cos(vUv.y * 14.0 - uTime * 0.6);

        float alpha = clamp(wave * fade + (scanX + scanY) * 0.045 * fade + border * 0.42, 0.0, 0.52);
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const thermoPlane = new THREE.Mesh(thermoGeo, thermoMat);
  thermoPlane.renderOrder = 3;
  thermoclineGroup.add(thermoPlane);

  // Clean subtle corner depth ticks around thermocline plane
  const borderEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(76, 0.08, 62));
  const borderMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.28,
  });
  const borderLines = new THREE.LineSegments(borderEdges, borderMat);
  thermoclineGroup.add(borderLines);

  bathymetryGroup.add(thermoclineGroup);
  group.add(bathymetryGroup);
  disposables.push(thermoGeo, thermoMat, borderEdges, borderMat);

  // 3. Subtle translucent water surface plane (Y = 0)
  const waterGeo = new THREE.PlaneGeometry(180, 140, 64, 48);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color('#2799b8') },
      uDeepColor: { value: new THREE.Color('#0c3354') },
      uLockdown: { value: 0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vWorldXZ;
      varying float vWave;
      void main() {
        vec3 p = position;
        float w = sin(p.x * 0.14 + uTime * 1.1) * 0.12 +
                  cos(p.z * 0.18 - uTime * 0.85) * 0.09 +
                  sin((p.x + p.z) * 0.22 + uTime * 1.4) * 0.05;
        p.y += w;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldXZ = wp.xz;
        vWave = w;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform float uLockdown;
      varying vec2 vWorldXZ;
      varying float vWave;
      void main() {
        float t = smoothstep(-34.0, 12.0, vWorldXZ.x);
        vec3 col = mix(uShallowColor, uDeepColor, t);
        // Specular wave crest highlight
        col += vec3(0.18, 0.34, 0.44) * smoothstep(0.06, 0.22, vWave);
        // Subtle darker tint during lockdown
        col = mix(col, col * 0.62, uLockdown);

        // Soft circular horizon fade
        float distFade = 1.0 - smoothstep(48.0, 82.0, length(vWorldXZ * vec2(0.8, 1.0)));
        float alpha = mix(0.28, 0.20, t) * distFade;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.renderOrder = 6;
  group.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // 4. Ambient deep-water marine snow / particulate field (Instanced/Points)
  const particleCount = 260;
  const pPositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pPositions[i * 3] = (Math.random() - 0.5) * 96;
    pPositions[i * 3 + 1] = -1.2 - Math.random() * 17.2;
    pPositions[i * 3 + 2] = (Math.random() - 0.5) * 64;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  const pMat = new THREE.PointsMaterial({
    color: 0x9bd6ec,
    size: 0.19,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  particles.renderOrder = 4;
  group.add(particles);
  disposables.push(pGeo, pMat);

  return {
    group,
    bathymetryGroup,
    waterMesh,
    thermoclineGroup,
    update: (elapsed: number, lockdownFactor: number) => {
      waterMat.uniforms.uTime.value = elapsed;
      waterMat.uniforms.uLockdown.value = lockdownFactor;
      thermoMat.uniforms.uTime.value = elapsed;
      particles.position.x = Math.sin(elapsed * 0.14) * 0.9;
      particles.position.y = Math.cos(elapsed * 0.18) * 0.25;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
