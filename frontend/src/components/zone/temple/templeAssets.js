import * as THREE from 'three';

const createSeededRandom = (seed = 1337) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Soft radial shadow texture for dynamic ground contact shadow
export const createShadowTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

// Soft glow sprite for fire halos, sun gleams, and sparks
export const createGlowTexture = (inner = 'rgba(255, 244, 190, 1)', mid = 'rgba(249, 115, 22, 0.55)') => {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.32, mid);
  grad.addColorStop(0.7, 'rgba(234, 88, 12, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

// Soft billowing dust/mist texture
export const createDustTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const rand = createSeededRandom(42);
  ctx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 7; i++) {
    const cx = 64 + (rand() - 0.5) * 34;
    const cy = 64 + (rand() - 0.5) * 34;
    const r = 24 + rand() * 20;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, 'rgba(235, 225, 200, 0.52)');
    g.addColorStop(0.6, 'rgba(205, 195, 170, 0.18)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

// PBR Stone Pathway Textures (Albedo + Bump + Roughness)
export const createStonePathwayTextures = () => {
  const size = 512;
  const rand = createSeededRandom(901);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  // Warm sunlit golden sandstone base
  const baseGrad = cCtx.createLinearGradient(0, 0, size, 0);
  baseGrad.addColorStop(0, '#5c4b37');
  baseGrad.addColorStop(0.14, '#a16207');
  baseGrad.addColorStop(0.5, '#d97706');
  baseGrad.addColorStop(0.86, '#a16207');
  baseGrad.addColorStop(1, '#5c4b37');
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#9a9a9a';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#b8b8b8';
  rCtx.fillRect(0, 0, size, size);

  // Subtle center worn path highlight (polished by running footsteps)
  const centerGlow = rCtx.createLinearGradient(140, 0, 372, 0);
  centerGlow.addColorStop(0, 'rgba(180,180,180,0)');
  centerGlow.addColorStop(0.5, 'rgba(115,115,115,0.7)');
  centerGlow.addColorStop(1, 'rgba(180,180,180,0)');
  rCtx.fillStyle = centerGlow;
  rCtx.fillRect(140, 0, 232, size);

  // Natural sandstone mottling & grain
  for (let i = 0; i < 1200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 2 + rand() * 8;
    const ry = 1.5 + rand() * 4;
    const light = rand() > 0.48;
    cCtx.fillStyle = light ? 'rgba(253, 230, 138, 0.08)' : 'rgba(69, 26, 3, 0.11)';
    cCtx.fillRect(x, y, rx, ry);

    bCtx.fillStyle = light ? 'rgba(220,220,220,0.14)' : 'rgba(60,60,60,0.16)';
    bCtx.fillRect(x, y, rx, ry);
  }

  // Interlocking carved temple flagstones
  const rowH = 64;
  for (let y = 0; y < size; y += rowH) {
    const offset = (y / rowH) % 2 === 0 ? 0 : 42;

    // Deep mortar line + stone bevels
    cCtx.strokeStyle = 'rgba(38, 17, 6, 0.85)';
    cCtx.lineWidth = 4;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(size, y);
    cCtx.stroke();

    bCtx.strokeStyle = '#141414';
    bCtx.lineWidth = 5;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();

    // Sunlit bevel edge on flagstone
    cCtx.strokeStyle = 'rgba(254, 240, 138, 0.32)';
    cCtx.lineWidth = 1.6;
    cCtx.beginPath();
    cCtx.moveTo(0, y + 3);
    cCtx.lineTo(size, y + 3);
    cCtx.stroke();

    bCtx.strokeStyle = '#dcdcdc';
    bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(0, y + 3);
    bCtx.lineTo(size, y + 3);
    bCtx.stroke();

    for (let x = offset; x < size; x += 85) {
      const tint = (rand() - 0.5) * 0.1;
      cCtx.fillStyle = tint > 0 ? `rgba(253, 224, 71, ${tint})` : `rgba(41, 20, 8, ${-tint})`;
      cCtx.fillRect(x + 2, y + 2, 81, rowH - 4);

      cCtx.strokeStyle = 'rgba(38, 17, 6, 0.8)';
      cCtx.lineWidth = 4;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x, y + rowH);
      cCtx.stroke();

      bCtx.strokeStyle = '#1a1a1a';
      bCtx.lineWidth = 5;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x, y + rowH);
      bCtx.stroke();
    }
  }

  // Carved Aztec Sun Medallions down the center runner lane
  const drawCarvedMedallion = (cx, cy, maxR) => {
    cCtx.save();
    bCtx.save();
    rCtx.save();

    // Outer recessed ring
    cCtx.strokeStyle = 'rgba(55, 22, 6, 0.72)';
    cCtx.lineWidth = 6;
    cCtx.beginPath();
    cCtx.arc(cx, cy, maxR, 0, Math.PI * 2);
    cCtx.stroke();

    bCtx.strokeStyle = '#202020';
    bCtx.lineWidth = 7;
    bCtx.beginPath();
    bCtx.arc(cx, cy, maxR, 0, Math.PI * 2);
    bCtx.stroke();

    // Inner relief spiral
    cCtx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
    cCtx.lineWidth = 2.5;
    bCtx.strokeStyle = '#e8e8e8';
    bCtx.lineWidth = 3;
    rCtx.strokeStyle = '#555555';
    rCtx.lineWidth = 3;

    const spiralPath = (ctx) => {
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 5; a += 0.16) {
        const r = (a / (Math.PI * 5)) * (maxR * 0.82);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    spiralPath(cCtx);
    spiralPath(bCtx);
    spiralPath(rCtx);

    cCtx.restore();
    bCtx.restore();
    rCtx.restore();
  };

  drawCarvedMedallion(256, 128, 48);
  drawCarvedMedallion(256, 384, 48);

  // Organic creeping emerald moss & damp soil along outer bridge stone borders (Zero pixel stairs!)
  for (let i = 0; i < 65; i++) {
    const my = rand() * size;
    const isLeft = i % 2 === 0;
    const mx = isLeft ? (rand() * 26) : (size - rand() * 26);
    const rx = 14 + rand() * 24;
    const ry = 12 + rand() * 28;
    cCtx.save();
    cCtx.translate(mx, my);
    cCtx.scale(rx / 20, ry / 20);
    const mg = cCtx.createRadialGradient(0, 0, 2, 0, 0, 20);
    mg.addColorStop(0, 'rgba(20, 83, 45, 0.85)');
    mg.addColorStop(0.55, 'rgba(22, 101, 52, 0.55)');
    mg.addColorStop(1, 'rgba(21, 128, 61, 0)');
    cCtx.fillStyle = mg;
    cCtx.beginPath();
    cCtx.arc(0, 0, 20, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();

    rCtx.fillStyle = 'rgba(235, 235, 235, 0.55)';
    rCtx.beginPath();
    rCtx.arc(mx, my, rx * 0.7, 0, Math.PI * 2);
    rCtx.fill();
  }

  const setup = (canvas, isSrgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 3);
    t.anisotropy = 4;
    if (isSrgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    map: setup(colorCanvas, true),
    bumpMap: setup(bumpCanvas, false),
    roughnessMap: setup(roughCanvas, false)
  };
};

// PBR Weathered Carved Temple Masonry (Pillars, Arches, Bridge Piers, Ruins)
export const createCarvedMasonryTextures = () => {
  const size = 512;
  const rand = createSeededRandom(2026);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Rich weathered basalt & warm sandstone ashlar tones
  const grad = cCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#686259');
  grad.addColorStop(0.55, '#524d46');
  grad.addColorStop(1, '#3b3732');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#8a8a8a';
  bCtx.fillRect(0, 0, size, size);

  // Coarse limestone pitting & weathering
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1.5 + rand() * 5;
    const h = 1.5 + rand() * 4;
    const bright = rand() > 0.52;
    cCtx.fillStyle = bright ? 'rgba(214, 211, 209, 0.08)' : 'rgba(28, 25, 23, 0.16)';
    cCtx.fillRect(x, y, w, h);
    bCtx.fillStyle = bright ? 'rgba(215, 215, 215, 0.18)' : 'rgba(40, 40, 40, 0.22)';
    bCtx.fillRect(x, y, w, h);
  }

  // Carved Ashlar masonry joints
  const rowH = 64;
  for (let y = 0; y < size; y += rowH) {
    cCtx.strokeStyle = 'rgba(20, 18, 16, 0.85)';
    cCtx.lineWidth = 4;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(size, y);
    cCtx.stroke();

    bCtx.strokeStyle = '#181818';
    bCtx.lineWidth = 5;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();

    cCtx.strokeStyle = 'rgba(231, 229, 228, 0.18)';
    cCtx.lineWidth = 1.5;
    cCtx.beginPath();
    cCtx.moveTo(0, y + 3);
    cCtx.lineTo(size, y + 3);
    cCtx.stroke();

    const offset = ((y / rowH) % 2) * 64;
    for (let x = offset; x < size; x += 128) {
      cCtx.strokeStyle = 'rgba(20, 18, 16, 0.78)';
      cCtx.lineWidth = 3.5;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x, y + rowH);
      cCtx.stroke();

      bCtx.strokeStyle = '#202020';
      bCtx.lineWidth = 4;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x, y + rowH);
      bCtx.stroke();
    }
  }

  // Subtle carved Aztec stepped-fret band near top
  cCtx.strokeStyle = 'rgba(180, 130, 50, 0.35)';
  cCtx.lineWidth = 3;
  bCtx.strokeStyle = '#e0e0e0';
  bCtx.lineWidth = 3;
  for (let x = 0; x < size; x += 48) {
    const drawFret = (ctx) => {
      ctx.beginPath();
      ctx.moveTo(x + 4, 48);
      ctx.lineTo(x + 4, 24);
      ctx.lineTo(x + 28, 24);
      ctx.lineTo(x + 28, 40);
      ctx.lineTo(x + 16, 40);
      ctx.stroke();
    };
    drawFret(cCtx);
    drawFret(bCtx);
  }

  // Jungle moss streaks & damp grime
  for (let i = 0; i < 40; i++) {
    const mx = rand() * size;
    const my = size * (0.4 + rand() * 0.55);
    const mw = 8 + rand() * 24;
    const mh = 18 + rand() * 44;
    const mGrad = cCtx.createLinearGradient(mx, my, mx, my + mh);
    mGrad.addColorStop(0, 'rgba(22, 101, 52, 0)');
    mGrad.addColorStop(0.4, 'rgba(22, 101, 52, 0.42)');
    mGrad.addColorStop(1, 'rgba(20, 83, 45, 0.08)');
    cCtx.fillStyle = mGrad;
    cCtx.fillRect(mx, my, mw, mh);
  }

  const setup = (canvas, isSrgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (isSrgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    map: setup(colorCanvas, true),
    bumpMap: setup(bumpCanvas, false)
  };
};

// PBR Organic Wood Bark Textures (Fallen Logs & Palm Trunks)
export const createWoodBarkTextures = () => {
  const size = 256;
  const rand = createSeededRandom(555);

  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d');

  cCtx.fillStyle = '#4a2c16';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const w = 2 + rand() * 5;
    const isDark = rand() > 0.42;
    cCtx.fillStyle = isDark ? 'rgba(34, 18, 7, 0.45)' : 'rgba(130, 82, 42, 0.32)';
    cCtx.fillRect(x, 0, w, size);
    bCtx.fillStyle = isDark ? 'rgba(30, 30, 30, 0.55)' : 'rgba(220, 220, 220, 0.45)';
    bCtx.fillRect(x, 0, w, size);
  }

  // Moss patches on damp jungle logs
  for (let m = 0; m < 18; m++) {
    const mx = rand() * size;
    const my = rand() * size;
    const mr = 10 + rand() * 18;
    const mg = cCtx.createRadialGradient(mx, my, 2, mx, my, mr);
    mg.addColorStop(0, 'rgba(34, 139, 58, 0.58)');
    mg.addColorStop(1, 'rgba(22, 101, 52, 0)');
    cCtx.fillStyle = mg;
    cCtx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
};

// Natural Stratified Canyon Cliff Rock Textures (No brick joints!)
export const createCliffRockTextures = () => {
  const size = 256;
  const rand = createSeededRandom(777);

  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d');

  const grad = cCtx.createRadialGradient(size * 0.5, size * 0.42, 18, size * 0.5, size * 0.5, size * 0.72);
  grad.addColorStop(0, '#5a5248');
  grad.addColorStop(0.55, '#423c35');
  grad.addColorStop(1, '#2b2722');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Natural fractured granite facets & mineral patches (Zero horizontal banding!)
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 8 + rand() * 24;
    const ry = 6 + rand() * 18;
    const ang = (rand() - 0.5) * Math.PI;
    const bright = rand() > 0.46;

    cCtx.save();
    cCtx.translate(x, y);
    cCtx.rotate(ang);
    cCtx.fillStyle = bright ? 'rgba(168, 158, 145, 0.14)' : 'rgba(22, 19, 17, 0.22)';
    cCtx.beginPath();
    cCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();

    bCtx.save();
    bCtx.translate(x, y);
    bCtx.rotate(ang);
    bCtx.fillStyle = bright ? 'rgba(225, 225, 225, 0.28)' : 'rgba(28, 28, 28, 0.30)';
    bCtx.beginPath();
    bCtx.ellipse(0, 0, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();
  }

  // Cragged geological fissure lines at varied angles
  for (let c = 0; c < 32; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    const baseAngle = (rand() - 0.5) * 1.4;
    cCtx.strokeStyle = 'rgba(18, 16, 14, 0.45)';
    cCtx.lineWidth = 1.2 + rand() * 1.8;
    bCtx.strokeStyle = '#1f1f1f';
    bCtx.lineWidth = 2 + rand() * 2;
    cCtx.beginPath();
    bCtx.beginPath();
    cCtx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += Math.cos(baseAngle + (rand() - 0.5) * 0.8) * (10 + rand() * 14);
      cy += Math.sin(baseAngle + (rand() - 0.5) * 0.8) * (10 + rand() * 14);
      cCtx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
    }
    cCtx.stroke();
    bCtx.stroke();
  }

  // Rich emerald moss clusters
  for (let m = 0; m < 28; m++) {
    const mx = rand() * size;
    const my = rand() * size * 0.78;
    const r = 14 + rand() * 28;
    const mg = cCtx.createRadialGradient(mx, my, 2, mx, my, r);
    mg.addColorStop(0, 'rgba(34, 118, 56, 0.62)');
    mg.addColorStop(0.6, 'rgba(22, 92, 46, 0.32)');
    mg.addColorStop(1, 'rgba(20, 83, 45, 0)');
    cCtx.fillStyle = mg;
    cCtx.beginPath();
    cCtx.arc(mx, my, r, 0, Math.PI * 2);
    cCtx.fill();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
};

// Procedural Seamless Organic River Wave Normal Map (Multi-wave non-grid ripples)
export const createWaterNormalTexture = () => {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);

  const waves = [
    [2, 1, 0.35, 0.4],
    [-3, 2, 0.28, 1.7],
    [1, -4, 0.24, 2.9],
    [5, 3, 0.16, 0.8],
    [-4, -5, 0.14, 4.1],
    [7, -2, 0.10, 2.2],
    [-6, 7, 0.08, 5.3],
    [9, 5, 0.06, 1.1]
  ];

  const heightAt = (u, v) => {
    const a = u * Math.PI * 2;
    const b = v * Math.PI * 2;
    let h = 0;
    for (let i = 0; i < waves.length; i++) {
      const [fx, fy, amp, ph] = waves[i];
      h += Math.sin(a * fx + b * fy + ph) * amp;
    }
    return h;
  };

  const eps = 1 / size;
  const strength = 1.65;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const dx = (heightAt(u + eps, v) - heightAt(u - eps, v)) * strength;
      const dy = (heightAt(u, v + eps) - heightAt(u, v - eps)) * strength;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const nx = (-dx / len) * 0.5 + 0.5;
      const ny = (-dy / len) * 0.5 + 0.5;
      const nz = (1 / len) * 0.5 + 0.5;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(nx * 255);
      img.data[idx + 1] = Math.round(ny * 255);
      img.data[idx + 2] = Math.round(nz * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 20);
  return tex;
};

// 360-Degree Cinematic Golden-Hour Sunlit Jungle Sky Dome Shader
export const createSkyDomeMesh = () => {
  const skyGeo = new THREE.SphereGeometry(310, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.28, 0.36, -0.88).normalize() },
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.35, 1.0);

        // Zenith emerald-teal -> upper mist -> warm amber golden horizon -> deep gorge mist
        vec3 zenithCol = vec3(0.03, 0.16, 0.19);
        vec3 midSkyCol = vec3(0.08, 0.34, 0.31);
        vec3 horizonCol = vec3(0.95, 0.62, 0.24);
        vec3 abyssCol = vec3(0.02, 0.12, 0.11);

        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.22, h);
          float t2 = smoothstep(0.18, 0.78, h);
          col = mix(horizonCol, midSkyCol, t1);
          col = mix(col, zenithCol, t2);
        } else {
          col = mix(horizonCol * 0.55, abyssCol, smoothstep(0.0, -0.22, h));
        }

        // Crisp Golden Solar Disc + Soft Atmospheric Haze & Horizon Mist
        float sunAmt = max(dot(dir, uSunDir), 0.0);
        col += vec3(1.0, 0.68, 0.28) * pow(sunAmt, 10.0) * 0.42;
        col += vec3(1.0, 0.9, 0.65) * pow(sunAmt, 140.0) * 0.85;
        float disc = smoothstep(0.9986, 0.9996, sunAmt);
        col = mix(col, vec3(1.0, 0.98, 0.88), disc);

        // Distant lush mountain ridge silhouette right along the horizon (0.0 .. 0.09)
        float mNoise = sin(dir.x * 11.0) * 0.028 + cos(dir.x * 23.0 + dir.z * 7.0) * 0.016 + sin(dir.x * 41.0) * 0.008;
        float ridgeH = 0.045 + mNoise;
        float inMountain = smoothstep(ridgeH + 0.01, ridgeH - 0.01, h) * step(-0.02, h);
        vec3 mountainCol = mix(vec3(0.06, 0.22, 0.19), horizonCol * 0.45, 0.35);
        col = mix(col, mountainCol, inMountain * 0.85);

        // Soft volumetric high-altitude mist bands
        float band = sin(dir.x * 9.0 + uTime * 0.08) * cos(dir.z * 7.0 - uTime * 0.05);
        float cloudMask = smoothstep(0.05, 0.45, h) * (1.0 - smoothstep(0.45, 0.85, h));
        col += vec3(0.96, 0.78, 0.46) * max(0.0, band) * cloudMask * 0.07;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.frustumCulled = false;
  return mesh;
};

// Procedural HDR-like IBL Environment Map for metallic gold/brass & wet stone sheen
export const createProceduralEnvMap = (renderer) => {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(20, 16, 12);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vPos;
        void main() {
          float y = vPos.y;
          vec3 sky = mix(vec3(0.95, 0.68, 0.28), vec3(0.14, 0.48, 0.42), smoothstep(0.0, 0.65, max(0.0, y)));
          vec3 ground = vec3(0.05, 0.14, 0.10);
          vec3 col = y >= 0.0 ? sky : mix(vec3(0.45, 0.30, 0.15), ground, smoothstep(0.0, -0.5, y));
          vec3 sunDir = normalize(vec3(0.3, 0.4, -0.85));
          col += vec3(1.0, 0.9, 0.65) * pow(max(dot(normalize(vPos), sunDir), 0.0), 16.0) * 1.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(dome);

    const renderTarget = pmrem.fromScene(envScene, 0.04);
    domeGeo.dispose();
    domeMat.dispose();
    pmrem.dispose();
    return renderTarget;
  } catch (e) {
    return null;
  }
};
