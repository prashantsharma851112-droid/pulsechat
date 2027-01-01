import * as THREE from 'three';

const createSeededRandom = (seed = 4242) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const smoothstep = (e0, e1, x) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// Hash-based non-periodic 2D gradient/value noise & FBM (Zero regular grid stripes!)
const hash2D = (ix, iz) => {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const valueNoise2D = (x, z) => {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
};

const fbm2D = (x, z, octaves = 4) => {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * (valueNoise2D(x * freq, z * freq) * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
};

// Analytic multi-elevation adventure island heightfield (shared by terrain mesh, player physics & props)
export const ISLAND_WORLD_HALF = 44;

const segDist = (px, pz, ax, az, bx, bz) => {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const c1 = vx * wx + vz * wz;
  if (c1 <= 0) return Math.hypot(px - ax, pz - az);
  const c2 = vx * vx + vz * vz;
  if (c2 <= c1) return Math.hypot(px - bx, pz - bz);
  const b = c1 / c2;
  return Math.hypot(px - (ax + b * vx), pz - (az + b * vz));
};

export const getIslandHeightAt = (x, z) => {
  const r = Math.hypot(x, z);
  // Base gently domed island profile dropping smoothly below sea level (y = 0) at r ~ 36.5
  let h = 2.85 * (1 - smoothstep(26.5, 38.5, r)) - 1.65 * smoothstep(35.0, 44.0, r);

  // Non-periodic smooth rolling meadow contours
  h += fbm2D(x * 0.065 + 4.1, z * 0.065 - 2.3, 3) * 0.55 * (1 - smoothstep(24, 36, r));

  // Sun Temple Sanctuary Plateau at (0, -21)
  const dTemple = Math.hypot(x - 0, z + 21);
  h += 1.45 * (1 - smoothstep(5.5, 11.5, dTemple));

  // Lovers' Cliffside Gazebo & Campfire Knoll at (-16, -9)
  const dCamp = Math.hypot(x + 16, z + 9);
  h += 2.05 * (1 - smoothstep(5.0, 11.0, dCamp));

  // Horseshoe Mountain Backdrop behind Waterfall at (20.0, -20.5), leaving an open front chute at (13.8, -13.8)
  const dPeak = Math.hypot(x - 20.0, z + 20.5);
  h += 9.8 * (1 - smoothstep(2.8, 8.2, dPeak));

  // Recessed Emerald Waterfall Lagoon Pool at (11.5, -11.5) & Bridge Creek Canyon running toward (7, -6.5)
  const dPool = Math.hypot(x - 11.6, z + 11.6);
  h -= 1.95 * (1 - smoothstep(3.0, 6.8, dPool));

  const dCreek = segDist(x, z, 11.5, -11.5, 7.2, -5.0);
  h -= 1.25 * (1 - smoothstep(1.2, 3.0, dCreek));

  return h;
};

// Distance to winding adventure cobblestone footpaths for realistic terrain coloring
const distToPath = (x, z) => {
  const d1 = segDist(x, z, 0, 26, 0, -17.5); // Sunrise Pier -> Plaza -> Sanctuary
  const d2 = segDist(x, z, 0, 2, -14.5, -7.2); // Plaza -> Campfire Gazebo
  const d3 = segDist(x, z, 0, -2, 5.2, -6.8); // Plaza -> Rope Bridge approach
  const d4 = segDist(x, z, 12.2, -8.5, 10.5, -10.5); // Bridge exit -> Lagoon overlook
  return Math.min(d1, d2, d3, d4);
};

// Sculpted Circular/Contoured Adventure Island Geometry + Heightmap UVs
export const createAdventureIslandGeometry = () => {
  const size = ISLAND_WORLD_HALF * 2;
  const segs = 80;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, getIslandHeightAt(x, z));
  }
  geo.computeVertexNormals();
  return geo;
};

// World-Aligned Procedural Island PBR Maps (Fast Single-Pass Height Grid, ~120ms, Zero Socket Stall!)
export const createIslandTerrainTextures = () => {
  const res = 384;
  const rand = createSeededRandom(8881);
  const stepWorld = (ISLAND_WORLD_HALF * 2) / (res - 1);

  // Single-pass heightfield cache avoids 3x redundant calls per pixel
  const hGrid = new Float32Array(res * res);
  for (let py = 0; py < res; py++) {
    const wz = ((py / (res - 1)) * 2 - 1) * ISLAND_WORLD_HALF;
    for (let px = 0; px < res; px++) {
      const wx = ((px / (res - 1)) * 2 - 1) * ISLAND_WORLD_HALF;
      hGrid[py * res + px] = getIslandHeightAt(wx, wz);
    }
  }

  const cCanvas = document.createElement('canvas');
  cCanvas.width = res;
  cCanvas.height = res;
  const cCtx = cCanvas.getContext('2d');
  const cImg = cCtx.createImageData(res, res);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = res;
  bCanvas.height = res;
  const bCtx = bCanvas.getContext('2d');
  const bImg = bCtx.createImageData(res, res);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = res;
  rCanvas.height = res;
  const rCtx = rCanvas.getContext('2d');
  const rImg = rCtx.createImageData(res, res);

  const setPixel = (img, idx, r, g, b) => {
    img.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
    img.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
    img.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
    img.data[idx + 3] = 255;
  };

  for (let py = 0; py < res; py++) {
    const wz = ((py / (res - 1)) * 2 - 1) * ISLAND_WORLD_HALF;
    const pyNext = Math.min(res - 1, py + 1);
    for (let px = 0; px < res; px++) {
      const wx = ((px / (res - 1)) * 2 - 1) * ISLAND_WORLD_HALF;
      const gIdx = py * res + px;
      const h = hGrid[gIdx];
      const hx = hGrid[py * res + Math.min(res - 1, px + 1)];
      const hz = hGrid[pyNext * res + px];
      const slope = Math.hypot(hx - h, hz - h) / stepWorld;

      // Fast 2-octave organic FBM + micro turf grain (zero grid stripes, <150ms build!)
      const macroFbm = fbm2D(wx * 0.12 + 11.7, wz * 0.12 - 6.2, 2);
      const detailFbm = fbm2D(wx * 0.65 - 3.4, wz * 0.65 + 8.9, 2);
      const speck = (rand() - 0.5) * 0.18;

      // Base Lush Sunlit Meadow Grass with clover & warm sun-bleached moss shifts
      let r = 46 + macroFbm * 18 + detailFbm * 12 + speck * 16;
      let g = 134 + macroFbm * 24 + detailFbm * 16 + speck * 18;
      let b = 52 + macroFbm * 8 + detailFbm * 8;
      let bump = 132 + detailFbm * 34 + speck * 28;
      let rough = 212 + macroFbm * 16;

      // Blend Golden Cove Sand near shoreline & waterfall lagoon basin
      const sandBlend = 1 - smoothstep(1.15, 2.3, h);
      if (sandBlend > 0) {
        const wet = 1 - smoothstep(0.05, 0.85, h);
        const ripple = detailFbm * 10;
        const sr = 218 - wet * 52 + ripple + speck * 14;
        const sg = 186 - wet * 46 + ripple + speck * 12;
        const sb = 122 - wet * 32 + ripple * 0.6 + speck * 8;
        r = r * (1 - sandBlend) + sr * sandBlend;
        g = g * (1 - sandBlend) + sg * sandBlend;
        b = b * (1 - sandBlend) + sb * sandBlend;
        bump = bump * (1 - sandBlend) + (122 + ripple * 1.4) * sandBlend;
        rough = rough * (1 - sandBlend) + (212 - wet * 135) * sandBlend;
      }

      // Blend Craggy Alpine Cliff Granite on Steep Slopes & Waterfall Peak
      const rockBlend = Math.max(smoothstep(0.45, 1.0, slope), smoothstep(6.0, 9.0, h));
      if (rockBlend > 0) {
        const strata = detailFbm * 0.8 + macroFbm * 0.4;
        const rr = 86 + strata * 26 + speck * 16;
        const rg = 80 + strata * 22 + speck * 14;
        const rb = 72 + strata * 18 + speck * 12;
        r = r * (1 - rockBlend) + rr * rockBlend;
        g = g * (1 - rockBlend) + rg * rockBlend;
        b = b * (1 - rockBlend) + rb * rockBlend;
        bump = bump * (1 - rockBlend) + (148 + strata * 68) * rockBlend;
        rough = rough * (1 - rockBlend) + 232 * rockBlend;
      }

      // Blend Natural Stone Flagstone / Gravel Footpath between Landmarks (Non-grid!)
      const dp = distToPath(wx, wz);
      const pathEdgeJitter = detailFbm * 0.35;
      const pathMask = (1 - smoothstep(1.15, 2.15, dp + pathEdgeJitter)) * smoothstep(1.55, 2.15, h) * (1 - rockBlend);
      if (pathMask > 0.01) {
        const stoneNoise = detailFbm;
        const isStone = stoneNoise > -0.1;
        const pr = (isStone ? 188 : 142) + detailFbm * 18 + speck * 14;
        const pg = (isStone ? 164 : 120) + detailFbm * 16 + speck * 12;
        const pb = (isStone ? 124 : 88) + detailFbm * 12 + speck * 10;
        r = r * (1 - pathMask) + pr * pathMask;
        g = g * (1 - pathMask) + pg * pathMask;
        b = b * (1 - pathMask) + pb * pathMask;
        bump = bump * (1 - pathMask) + ((isStone ? 174 : 96) + stoneNoise * 38) * pathMask;
        rough = rough * (1 - pathMask) + (isStone ? 168 : 225) * pathMask;
      }

      const idx = (py * res + px) * 4;
      setPixel(cImg, idx, r, g, b);
      setPixel(bImg, idx, bump, bump, bump);
      setPixel(rImg, idx, rough, rough, rough);
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);

  return { map, bumpMap, roughnessMap };
};

// Animated Waterfall Foam Curtain Texture
export const createWaterfallTexture = () => {
  const w = 192;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = createSeededRandom(313);

  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0, 'rgba(14, 165, 233, 0.08)');
  bg.addColorStop(0.16, 'rgba(56, 189, 248, 0.72)');
  bg.addColorStop(0.5, 'rgba(224, 242, 254, 0.94)');
  bg.addColorStop(0.84, 'rgba(56, 189, 248, 0.72)');
  bg.addColorStop(1, 'rgba(14, 165, 233, 0.08)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Sparkling cascading rush ribbons & frothy white cresting droplets
  for (let i = 0; i < 160; i++) {
    const sx = 14 + rand() * (w - 28);
    const sy = rand() * h;
    const sw = 2 + rand() * 7;
    const sh = 28 + rand() * 88;
    ctx.fillStyle = rand() > 0.3 ? 'rgba(255, 255, 255, 0.65)' : 'rgba(103, 232, 249, 0.45)';
    ctx.fillRect(sx, sy, sw, sh);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};
