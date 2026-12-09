import * as THREE from 'three';

/**
 * Generates realistic tiled asphalt aggregate texture and matching roughness map
 * for photorealistic ground reflections.
 */
export function createAsphaltTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  cCtx.fillStyle = '#1c222b';
  cCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#999999';
  rCtx.fillRect(0, 0, size, size);

  // Mineral aggregate speckles
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 1.8 + 0.4;
    const v = 22 + Math.floor(Math.random() * 34);
    cCtx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
    cCtx.fillRect(x, y, r, r);

    const rv = 110 + Math.floor(Math.random() * 120);
    rCtx.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
    rCtx.fillRect(x, y, r, r);
  }

  // Subtle weathered tire wear streaks horizontally
  for (let i = 0; i < 45; i++) {
    const y = Math.random() * size;
    cCtx.fillStyle = 'rgba(12, 15, 20, 0.14)';
    cCtx.fillRect(0, y, size, 2 + Math.random() * 6);
    rCtx.fillStyle = 'rgba(85, 85, 85, 0.2)';
    rCtx.fillRect(0, y, size, 3 + Math.random() * 6);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(18, 18);
  map.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(18, 18);

  return { map, roughnessMap };
}

/**
 * Generates woven cotton/twill fabric texture for realistic worker clothing.
 */
export function createFabricTexture(
  baseHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.16;
  for (let y = 0; y < size; y += 4) {
    ctx.fillRect(0, y, size, 1.5);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillRect(x, 0, 1.5, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates realistic red/white DOT conspicuity safety tape texture for commercial trucks.
 */
export function createDotSafetyTapeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  const segW = 64;
  for (let x = 0; x < 512; x += segW) {
    ctx.fillStyle = (x / segW) % 2 === 0 ? '#dc2626' : '#f8fafc';
    ctx.fillRect(x, 0, segW, 32);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates commercial rubber tire tread bump texture.
 */
export function createTireTreadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#11161f';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#27303f';
  for (let y = 0; y < 256; y += 16) {
    ctx.fillRect(16, y, 52, 9);
    ctx.fillRect(88, y + 6, 80, 9);
    ctx.fillRect(188, y, 52, 9);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 10);
  return tex;
}

/**
 * Generates realistic atmospheric horizon sky dome texture (twilight-to-golden-hour gradient).
 */
export function createAtmosphericSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#0c192c');
  grad.addColorStop(0.36, '#1a2f4e');
  grad.addColorStop(0.49, '#4c6583');
  grad.addColorStop(0.54, '#8b6e58'); // warm golden-hour horizon glow
  grad.addColorStop(0.62, '#1e2530');
  grad.addColorStop(1.0, '#0e131b');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
