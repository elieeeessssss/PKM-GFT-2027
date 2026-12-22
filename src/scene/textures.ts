import * as THREE from 'three';

export interface ProceduralTextureSet {
  hullAlbedo: THREE.CanvasTexture;
  hullAnechoic: THREE.CanvasTexture;
  hullBump: THREE.CanvasTexture;
  faradayAlbedo: THREE.CanvasTexture;
  helipadDeck: THREE.CanvasTexture;
  dockGrating: THREE.CanvasTexture;
  seabedAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. HY-steel / Titanium brushed hull texture with panel seams
  const [hullC, hullCtx] = makeCanvas(512, 512);
  hullCtx.fillStyle = '#5c6b7a';
  hullCtx.fillRect(0, 0, 512, 512);

  // Subtle horizontal brushed steel streaks
  for (let y = 0; y < 512; y += 2) {
    const delta = Math.sin(y * 0.43) * 8 + (Math.random() - 0.5) * 10;
    const v = Math.max(70, Math.min(132, Math.round(98 + delta)));
    hullCtx.fillStyle = `rgb(${v - 4}, ${v + 4}, ${v + 12})`;
    hullCtx.fillRect(0, y, 512, 2);
  }
  // Welded plate seams & rivets
  hullCtx.strokeStyle = 'rgba(20, 30, 42, 0.55)';
  hullCtx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    hullCtx.beginPath();
    hullCtx.moveTo(0, p);
    hullCtx.lineTo(512, p);
    hullCtx.stroke();
    hullCtx.beginPath();
    hullCtx.moveTo(p, 0);
    hullCtx.lineTo(p, 512);
    hullCtx.stroke();
  }
  hullCtx.fillStyle = 'rgba(185, 205, 224, 0.35)';
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 16; col++) {
      const rx = col * 32 + 16;
      const ry = row * 128 + 10;
      hullCtx.fillRect(rx, ry, 3, 3);
      hullCtx.fillRect(rx, ry + 108, 3, 3);
    }
  }
  const hullAlbedo = configureTexture(hullC, true, maxAnisotropy, 2, 1);

  // 2. Anechoic acoustic coating tile pattern (subtle dark slate-navy tiles)
  const [anecC, anecCtx] = makeCanvas(512, 512);
  anecCtx.fillStyle = '#2b3642';
  anecCtx.fillRect(0, 0, 512, 512);
  const tile = 32;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const shade = 42 + ((x * 7 + y * 13) % 14);
      anecCtx.fillStyle = `rgb(${shade - 3}, ${shade + 4}, ${shade + 12})`;
      anecCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      anecCtx.strokeStyle = 'rgba(12, 18, 28, 0.65)';
      anecCtx.lineWidth = 2;
      anecCtx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
    }
  }
  const hullAnechoic = configureTexture(anecC, true, maxAnisotropy, 3, 2);

  // 3. Shared bump map for welded rings & tile grooves
  const [bumpC, bumpCtx] = makeCanvas(512, 512);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += tile) {
    bumpCtx.fillStyle = '#383838';
    bumpCtx.fillRect(0, y, 512, 3);
  }
  for (let x = 0; x < 512; x += tile) {
    bumpCtx.fillStyle = '#404040';
    bumpCtx.fillRect(x, 0, 3, 512);
  }
  const hullBump = configureTexture(bumpC, false, maxAnisotropy, 3, 2);

  // 4. Faraday EMP-shield copper-bronze/slate rib texture
  const [faraC, faraCtx] = makeCanvas(512, 512);
  faraCtx.fillStyle = '#303b46';
  faraCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 24) {
    faraCtx.fillStyle = x % 48 === 0 ? 'rgba(182, 128, 72, 0.34)' : 'rgba(60, 74, 88, 0.5)';
    faraCtx.fillRect(x, 0, 8, 512);
  }
  for (let y = 0; y < 512; y += 32) {
    faraCtx.strokeStyle = 'rgba(182, 128, 72, 0.25)';
    faraCtx.lineWidth = 2;
    faraCtx.beginPath();
    faraCtx.moveTo(0, y);
    faraCtx.lineTo(512, y);
    faraCtx.stroke();
  }
  const faradayAlbedo = configureTexture(faraC, true, maxAnisotropy, 2, 1);

  // 5. Floating Helipad deck texture ("H" marking + safety octagon ring)
  const [heliC, heliCtx] = makeCanvas(512, 512);
  heliCtx.fillStyle = '#25313d';
  heliCtx.fillRect(0, 0, 512, 512);
  // Subtle non-slip speckle
  for (let i = 0; i < 4500; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const s = 32 + Math.floor(Math.random() * 24);
    heliCtx.fillStyle = `rgb(${s}, ${s + 8}, ${s + 16})`;
    heliCtx.fillRect(px, py, 2, 2);
  }
  // Outer yellow aiming circle
  heliCtx.strokeStyle = '#e5a93b';
  heliCtx.lineWidth = 14;
  heliCtx.beginPath();
  heliCtx.arc(256, 256, 178, 0, Math.PI * 2);
  heliCtx.stroke();

  // Inner white ring
  heliCtx.strokeStyle = 'rgba(232, 240, 248, 0.6)';
  heliCtx.lineWidth = 4;
  heliCtx.setLineDash([16, 12]);
  heliCtx.beginPath();
  heliCtx.arc(256, 256, 210, 0, Math.PI * 2);
  heliCtx.stroke();
  heliCtx.setLineDash([]);

  // Crisp H symbol
  heliCtx.fillStyle = '#eef4fa';
  heliCtx.fillRect(172, 148, 38, 216);
  heliCtx.fillRect(302, 148, 38, 216);
  heliCtx.fillRect(172, 237, 168, 38);

  const helipadDeck = configureTexture(heliC, true, maxAnisotropy, 1, 1);
  helipadDeck.wrapS = THREE.ClampToEdgeWrapping;
  helipadDeck.wrapT = THREE.ClampToEdgeWrapping;

  // 6. Industrial deck grating for Shallow Hub
  const [dockC, dockCtx] = makeCanvas(256, 256);
  dockCtx.fillStyle = '#334150';
  dockCtx.fillRect(0, 0, 256, 256);
  dockCtx.strokeStyle = '#1f2933';
  dockCtx.lineWidth = 3;
  for (let i = 0; i < 256; i += 16) {
    dockCtx.beginPath();
    dockCtx.moveTo(i, 0);
    dockCtx.lineTo(i, 256);
    dockCtx.stroke();
    dockCtx.beginPath();
    dockCtx.moveTo(0, i);
    dockCtx.lineTo(256, i);
    dockCtx.stroke();
  }
  const dockGrating = configureTexture(dockC, true, maxAnisotropy, 3, 3);

  // 7. Seabed sediment subtle micro-detail
  const [bedC, bedCtx] = makeCanvas(512, 512);
  bedCtx.fillStyle = '#8b9aa3';
  bedCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const sz = 1 + Math.random() * 4;
    const v = 115 + Math.floor(Math.random() * 42);
    bedCtx.fillStyle = `rgb(${v - 8}, ${v}, ${v + 8})`;
    bedCtx.fillRect(px, py, sz, sz * 0.7);
  }
  // Subtle sand ripples
  bedCtx.strokeStyle = 'rgba(220, 234, 240, 0.14)';
  bedCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 22) {
    bedCtx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const yy = y + Math.sin(x * 0.05 + y * 0.1) * 5;
      if (x === 0) bedCtx.moveTo(x, yy);
      else bedCtx.lineTo(x, yy);
    }
    bedCtx.stroke();
  }
  const seabedAlbedo = configureTexture(bedC, true, maxAnisotropy, 10, 8);

  // 8. Soft radial contact shadow sprite
  const [shC, shCtx] = makeCanvas(256, 256);
  const grad = shCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(2, 8, 16, 0.78)');
  grad.addColorStop(0.55, 'rgba(2, 8, 16, 0.34)');
  grad.addColorStop(1, 'rgba(2, 8, 16, 0.0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadow = configureTexture(shC, false, maxAnisotropy, 1, 1);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  const all = [
    hullAlbedo,
    hullAnechoic,
    hullBump,
    faradayAlbedo,
    helipadDeck,
    dockGrating,
    seabedAlbedo,
    contactShadow,
  ];

  return {
    hullAlbedo,
    hullAnechoic,
    hullBump,
    faradayAlbedo,
    helipadDeck,
    dockGrating,
    seabedAlbedo,
    contactShadow,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
