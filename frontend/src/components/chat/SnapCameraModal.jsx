import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  RefreshCw,
  Download,
  Send,
  Zap,
  ZapOff,
  Layers,
  Type,
  Image as ImageIcon,
  Camera
} from 'lucide-react';
import { useBackHandler } from '../../utils/backNavigation';
import {
  getSnapFaceLandmarker,
  detectMediaPipeFaces,
  matchAndSmoothFaces
} from '../../utils/snapFaceTracker';

/**
 * Color / Mood Lenses (GPU-composited via CSS filter during live preview = 0ms CPU overhead!)
 */
const COLOR_FILTERS = [
  { id: 'normal', name: 'Normal', badge: '✨', css: 'none', tint: null },
  { id: 'glow', name: 'Soft Glow', badge: '🌟', css: 'brightness(1.08) contrast(1.04) saturate(1.12)', tint: 'rgba(255, 228, 196, 0.08)' },
  { id: 'golden', name: 'Golden Hour', badge: '🌅', css: 'saturate(1.28) contrast(1.06) sepia(0.18) brightness(1.05)', tint: 'rgba(255, 165, 0, 0.10)' },
  { id: 'vivid', name: 'Vivid', badge: '🎨', css: 'saturate(1.45) contrast(1.12)', tint: null },
  { id: 'cyber', name: 'Cyber Neon', badge: '⚡', css: 'contrast(1.18) saturate(1.35) hue-rotate(-14deg)', tint: 'rgba(56, 189, 248, 0.10)' },
  { id: 'dreamy', name: 'Rosy', badge: '🌸', css: 'brightness(1.06) saturate(1.15) hue-rotate(342deg)', tint: 'rgba(244, 114, 182, 0.12)' },
  { id: 'retro', name: 'Retro Film', badge: '🎞️', css: 'sepia(0.45) contrast(1.08) brightness(0.96)', tint: 'rgba(120, 53, 15, 0.10)' },
  { id: 'noir', name: 'Noir B&W', badge: '🖤', css: 'grayscale(1) contrast(1.25) brightness(1.04)', tint: null }
];

/**
 * AR Face Filters (tracked across 1..6 faces simultaneously; stackable in Multi-AR mode)
 */
const FACE_FILTERS = [
  { id: 'none', name: 'Clean', emoji: '📷' },
  { id: 'dog', name: 'Puppy', emoji: '🐶' },
  { id: 'rainbow', name: 'Rainbow', emoji: '🌈' },
  { id: 'butterfly', name: 'Butterflies', emoji: '🦋' },
  { id: 'bunny', name: 'Bunny', emoji: '🐰' },
  { id: 'cat', name: 'Kitty', emoji: '🐱' },
  { id: 'crown', name: 'Flower Crown', emoji: '👑' },
  { id: 'shades', name: 'Cool Shades', emoji: '😎' },
  { id: 'love', name: 'Heart Eyes', emoji: '😍' },
  { id: 'cyber_visor', name: 'Cyber HUD', emoji: '🤖' },
  { id: 'angel', name: 'Angel Halo', emoji: '😇' },
  { id: 'devil', name: 'Devil Horns', emoji: '😈' },
  { id: 'mustache', name: 'Gent', emoji: '🥸' },
  { id: 'party', name: 'Party', emoji: '🥳' }
];

/**
 * Pre-rendered offscreen emoji sprite cache to eliminate per-frame text layout jank on mobile.
 */
const emojiSpriteCache = new Map();
function getEmojiSprite(emoji) {
  if (emojiSpriteCache.has(emoji)) return emojiSpriteCache.get(emoji);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 72;
  c.height = 72;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.font = '52px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 36, 38);
  }
  emojiSpriteCache.set(emoji, c);
  return c;
}

function drawRoundedRectPath(ctx, rx, ry, rw, rh, radii) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(rx, ry, rw, rh, radii);
    return;
  }
  const r = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
  const [tl = 0, tr = 0, br = 0, bl = 0] = r;
  ctx.moveTo(rx + tl, ry);
  ctx.lineTo(rx + rw - tr, ry);
  ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + tr);
  ctx.lineTo(rx + rw, ry + rh - br);
  ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - br, ry + rh);
  ctx.lineTo(rx + bl, ry + rh);
  ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - bl);
  ctx.lineTo(rx, ry + tl);
  ctx.quadraticCurveTo(rx, ry, rx + tl, ry);
}

function drawVectorHeart(ctx, hx, hy, size, fill) {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.fillStyle = fill;
  ctx.beginPath();
  const s = size * 0.5;
  ctx.moveTo(0, s * 0.72);
  ctx.bezierCurveTo(-s * 1.15, s * 0.05, -s * 1.1, -s * 0.9, 0, -s * 0.35);
  ctx.bezierCurveTo(s * 1.1, -s * 0.9, s * 1.15, s * 0.05, 0, s * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function scaleFaceForZoom(face, zoomLevel) {
  if (!zoomLevel || zoomLevel === 1) return face;
  const sp = (pt) => pt ? ({ x: (pt.x - 0.5) * zoomLevel + 0.5, y: (pt.y - 0.5) * zoomLevel + 0.5 }) : pt;
  return {
    ...face,
    nx: (face.nx - 0.5) * zoomLevel + 0.5,
    ny: (face.ny - 0.5) * zoomLevel + 0.5,
    nw: face.nw * zoomLevel,
    nh: face.nh * zoomLevel,
    forehead: sp(face.forehead),
    chin: sp(face.chin),
    leftTemple: sp(face.leftTemple),
    rightTemple: sp(face.rightTemple),
    leftCheek: sp(face.leftCheek),
    rightCheek: sp(face.rightCheek),
    leftEye: sp(face.leftEye),
    rightEye: sp(face.rightEye),
    nose: sp(face.nose),
    noseBridge: sp(face.noseBridge),
    upperLip: sp(face.upperLip),
    lowerLip: sp(face.lowerLip),
    mouthLeft: sp(face.mouthLeft),
    mouthRight: sp(face.mouthRight),
    mouth: sp(face.mouth)
  };
}

/**
 * Compute exact object-fit: cover projection metrics so canvas overlay aligns pixel-for-pixel
 * with the underlying <video> on any phone screen aspect ratio.
 */
function computeCoverBox(vw, vh, cw, ch) {
  if (!vw || !vh || !cw || !ch) {
    return { drawW: cw || 1, drawH: ch || 1, offsetX: 0, offsetY: 0 };
  }
  const videoAR = vw / vh;
  const boxAR = cw / ch;
  if (videoAR > boxAR) {
    const drawH = ch;
    const drawW = ch * videoAR;
    return { drawW, drawH, offsetX: (cw - drawW) * 0.5, offsetY: 0 };
  }
  const drawW = cw;
  const drawH = cw / videoAR;
  return { drawW, drawH, offsetX: 0, offsetY: (ch - drawH) * 0.5 };
}

/**
 * Draw an AR face filter anchored accurately to 478 facial landmarks and scaled proportionally to actual face size.
 */
function drawFaceFilterOverlay(ctx, filterId, face, canvasW, canvasH, timeSec, coverBox = null) {
  const { drawW, drawH, offsetX, offsetY } = coverBox || { drawW: canvasW, drawH: canvasH, offsetX: 0, offsetY: 0 };
  const mapX = (nx) => offsetX + nx * drawW;
  const mapY = (ny) => offsetY + ny * drawH;
  const mapPt = (pt, fbX, fbY) => pt ? { x: mapX(pt.x), y: mapY(pt.y) } : { x: fbX, y: fbY };

  const x = mapX(face.nx);
  const y = mapY(face.ny);
  const rawW = face.nw * drawW;
  const rawH = face.nh * drawH;

  const leftEye = mapPt(face.leftEye, x + rawW * 0.34, y + rawH * 0.38);
  const rightEye = mapPt(face.rightEye, x + rawW * 0.66, y + rawH * 0.38);
  const midEye = { x: (leftEye.x + rightEye.x) * 0.5, y: (leftEye.y + rightEye.y) * 0.5 };
  const nose = mapPt(face.nose, x + rawW * 0.5, y + rawH * 0.56);
  const noseBridge = mapPt(face.noseBridge, midEye.x, midEye.y);
  const mouth = mapPt(face.mouth, x + rawW * 0.5, y + rawH * 0.76);
  const upperLip = mapPt(face.upperLip, mouth.x, mouth.y);
  const lowerLip = mapPt(face.lowerLip, mouth.x, mouth.y);
  const mouthLeft = mapPt(face.mouthLeft, mouth.x - rawW * 0.16, mouth.y);
  const mouthRight = mapPt(face.mouthRight, mouth.x + rawW * 0.16, mouth.y);
  const forehead = mapPt(face.forehead, x + rawW * 0.5, y);
  const chin = mapPt(face.chin, x + rawW * 0.5, y + rawH);
  const leftTemple = mapPt(face.leftTemple, x, midEye.y);
  const rightTemple = mapPt(face.rightTemple, x + rawW, midEye.y);
  const leftCheek = mapPt(face.leftCheek, leftEye.x - rawW * 0.08, nose.y + rawH * 0.03);
  const rightCheek = mapPt(face.rightCheek, rightEye.x + rawW * 0.08, nose.y + rawH * 0.03);

  const eyeDist = Math.max(10, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));
  const templeDist = Math.hypot(rightTemple.x - leftTemple.x, rightTemple.y - leftTemple.y);
  const h = Math.max(eyeDist * 2.25, Math.hypot(chin.x - forehead.x, chin.y - forehead.y));
  const w = Math.max(templeDist, eyeDist * 2.02, h * 0.72);
  const mouthW = Math.max(eyeDist * 0.74, Math.hypot(mouthRight.x - mouthLeft.x, mouthRight.y - mouthLeft.y));
  const angle = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
  const cx = forehead.x;
  const yaw = face.yaw || 0;
  const mouthOpen = face.mouthOpen || 0;
  const smile = face.smile || 0;

  ctx.save();

  switch (filterId) {
    case 'dog': {
      // Soft glowing cheeks
      [-1, 1].forEach((side) => {
        const ck = side < 0 ? leftCheek : rightCheek;
        const g = ctx.createRadialGradient(ck.x, ck.y, 1, ck.x, ck.y, w * 0.13);
        g.addColorStop(0, 'rgba(251, 146, 160, 0.35)');
        g.addColorStop(1, 'rgba(251, 146, 160, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ck.x, ck.y, w * 0.13, 0, Math.PI * 2);
        ctx.fill();
      });

      // Floppy puppy ears pinned tightly at top temples, scaled to face size
      [-1, 1].forEach((side) => {
        const temple = side < 0 ? leftTemple : rightTemple;
        const earAnchorX = temple.x * 0.62 + forehead.x * 0.38;
        const earAnchorY = temple.y * 0.25 + forehead.y * 0.75;
        ctx.save();
        ctx.translate(earAnchorX, earAnchorY);
        ctx.rotate(angle + side * (0.28 + Math.sin(timeSec * 3.4 + side) * 0.05));
        const earW = w * 0.24;
        const earH = h * 0.36;
        const earGrad = ctx.createLinearGradient(0, 0, 0, earH * 0.8);
        earGrad.addColorStop(0, '#9a6334');
        earGrad.addColorStop(1, '#5c3618');
        ctx.fillStyle = earGrad;
        ctx.beginPath();
        ctx.ellipse(0, earH * 0.25, earW * 0.5, earH * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ddb082';
        ctx.beginPath();
        ctx.ellipse(0, earH * 0.3, earW * 0.27, earH * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Glossy 3D puppy nose on exact nose tip
      ctx.save();
      ctx.translate(nose.x, nose.y);
      ctx.rotate(angle);
      const nW = w * 0.12;
      const nH = w * 0.082;
      const nGrad = ctx.createRadialGradient(-nW * 0.25, -nH * 0.25, 1, 0, 0, nW * 1.1);
      nGrad.addColorStop(0, '#4b3022');
      nGrad.addColorStop(1, '#1a0e08');
      ctx.fillStyle = nGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, nW, nH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.beginPath();
      ctx.ellipse(-nW * 0.3, -nH * 0.32, nW * 0.28, nH * 0.22, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Animated puppy tongue sized cleanly to mouth width — pops out when mouth opens!
      const tongueExtend = mouthOpen > 0.2 ? Math.min(1, (mouthOpen - 0.12) * 1.45) : 0.42;
      const wag = Math.sin(timeSec * 8) * (mouthW * 0.04);
      ctx.save();
      ctx.translate(lowerLip.x, lowerLip.y);
      ctx.rotate(angle);
      const tW = mouthW * 0.36;
      const tLen = h * (0.11 + tongueExtend * 0.13) + Math.abs(wag);
      const tGrad = ctx.createLinearGradient(0, 0, 0, tLen);
      tGrad.addColorStop(0, '#fb7185');
      tGrad.addColorStop(1, '#f43f5e');
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      drawRoundedRectPath(ctx, -tW * 0.5, 0, tW, tLen, [3, 3, tW * 0.5, tW * 0.5]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(159, 18, 57, 0.55)';
      ctx.lineWidth = Math.max(1.2, w * 0.008);
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.lineTo(0, tLen * 0.72);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'rainbow': {
      // Rosy Snapchat glow cheeks
      [-1, 1].forEach((side) => {
        const ck = side < 0 ? leftCheek : rightCheek;
        const g = ctx.createRadialGradient(ck.x, ck.y, 1, ck.x, ck.y, w * 0.14);
        g.addColorStop(0, 'rgba(251, 113, 133, 0.42)');
        g.addColorStop(1, 'rgba(251, 113, 133, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ck.x, ck.y, w * 0.14, 0, Math.PI * 2);
        ctx.fill();
      });

      // Flowing Snapchat Rainbow stream scaled cleanly to mouth width!
      const isMouthOpen = mouthOpen > 0.2;
      const intensity = isMouthOpen ? Math.min(1, (mouthOpen - 0.1) * 1.6) : 0.22;
      const streamH = h * (isMouthOpen ? 0.5 + intensity * 0.34 : 0.11);
      const streamW = mouthW * 0.88;
      const stripes = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7'];
      ctx.save();
      ctx.translate(mouth.x, mouth.y);
      ctx.rotate(angle);
      ctx.globalAlpha = isMouthOpen ? 0.9 : 0.42;
      const stripeW = streamW / stripes.length;
      for (let s = 0; s < stripes.length; s++) {
        const sx = -streamW * 0.5 + s * stripeW;
        const wave = Math.sin(timeSec * 9 + s * 0.7) * (w * 0.012);
        ctx.fillStyle = stripes[s];
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + stripeW + 0.6, 0);
        ctx.lineTo(sx + stripeW + 0.6 + wave, streamH);
        ctx.lineTo(sx + wave, streamH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#ffffff';
      [-0.36, 0, 0.36].forEach((ox, idx) => {
        ctx.beginPath();
        ctx.arc(ox * streamW, idx === 1 ? 3 : 0, streamW * 0.2, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
      break;
    }

    case 'butterfly': {
      // Soft golden cheek glow
      [-1, 1].forEach((side) => {
        const ck = side < 0 ? leftCheek : rightCheek;
        const g = ctx.createRadialGradient(ck.x, ck.y, 1, ck.x, ck.y, w * 0.14);
        g.addColorStop(0, 'rgba(251, 191, 36, 0.32)');
        g.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ck.x, ck.y, w * 0.14, 0, Math.PI * 2);
        ctx.fill();
      });

      const bSprite = getEmojiSprite('🦋');
      const gSprite = getEmojiSprite('✨');
      ctx.save();
      ctx.translate(forehead.x, forehead.y);
      ctx.rotate(angle);
      const pts = [
        [-0.42, -0.06, 0.2],
        [-0.22, -0.18, 0.25],
        [0, -0.22, 0.3],
        [0.22, -0.18, 0.25],
        [0.42, -0.06, 0.2]
      ];
      pts.forEach(([ox, oy, sz], idx) => {
        const flap = 0.85 + Math.sin(timeSec * 8 + idx * 1.1) * 0.16;
        const hover = Math.sin(timeSec * 3.5 + idx) * (h * 0.025);
        const bw = w * sz;
        if (bSprite) {
          ctx.save();
          ctx.translate(ox * w, oy * h + hover);
          ctx.scale(flap, 1);
          ctx.drawImage(bSprite, -bw * 0.5, -bw * 0.5, bw, bw);
          ctx.restore();
        }
        if (gSprite && idx % 2 === 0) {
          const sw = w * 0.12;
          ctx.drawImage(gSprite, ox * w * 1.15 - sw * 0.5, oy * h - hover - sw * 0.5, sw, sw);
        }
      });
      ctx.restore();
      break;
    }

    case 'bunny': {
      ctx.save();
      ctx.translate(forehead.x + yaw * w * 0.04, forehead.y - h * 0.03);
      ctx.rotate(angle);
      [-1, 1].forEach((side) => {
        ctx.save();
        ctx.translate(side * w * 0.24, 0);
        ctx.rotate(side * (0.14 + Math.sin(timeSec * 3.5 + side) * 0.06));
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(0, -h * 0.26, w * 0.115, h * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fda4af';
        ctx.beginPath();
        ctx.ellipse(0, -h * 0.24, w * 0.062, h * 0.21, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      ctx.restore();

      [-1, 1].forEach((side) => {
        const ck = side < 0 ? leftCheek : rightCheek;
        ctx.fillStyle = 'rgba(251, 113, 133, 0.36)';
        ctx.beginPath();
        ctx.ellipse(ck.x, ck.y, w * 0.11, w * 0.07, angle, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.save();
      ctx.translate(nose.x, nose.y);
      ctx.rotate(angle);
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.075, w * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = Math.max(1.5, w * 0.012);
      [-1, 1].forEach((side) => {
        [-0.12, 0.04, 0.2].forEach((dy) => {
          ctx.beginPath();
          ctx.moveTo(side * w * 0.1, h * dy * 0.2);
          ctx.lineTo(side * w * 0.36, h * dy * 0.55);
          ctx.stroke();
        });
      });
      ctx.restore();
      break;
    }

    case 'cat': {
      ctx.save();
      ctx.translate(forehead.x + yaw * w * 0.04, forehead.y);
      ctx.rotate(angle);
      [-1, 1].forEach((side) => {
        ctx.save();
        ctx.translate(side * w * 0.31, 0);
        ctx.rotate(side * 0.25);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(-w * 0.14, 0);
        ctx.lineTo(0, -h * 0.27);
        ctx.lineTo(w * 0.14, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.moveTo(-w * 0.08, -h * 0.02);
        ctx.lineTo(0, -h * 0.19);
        ctx.lineTo(w * 0.08, -h * 0.02);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
      ctx.restore();

      ctx.save();
      ctx.translate(nose.x, nose.y);
      ctx.rotate(angle);
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(-w * 0.06, -w * 0.03);
      ctx.lineTo(w * 0.06, -w * 0.03);
      ctx.lineTo(0, w * 0.05);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = Math.max(1.5, w * 0.011);
      [-1, 1].forEach((side) => {
        [-1, 0, 1].forEach((row) => {
          ctx.beginPath();
          ctx.moveTo(side * w * 0.12, row * w * 0.03);
          ctx.lineTo(side * w * 0.38, row * w * 0.075);
          ctx.stroke();
        });
      });
      ctx.restore();
      break;
    }

    case 'crown': {
      ctx.save();
      ctx.translate(forehead.x, forehead.y - h * 0.02);
      ctx.rotate(angle);
      const colors = ['#f472b6', '#fbbf24', '#ec4899', '#a855f7', '#fb7185'];
      for (let i = 0; i < 5; i++) {
        const ratio = (i / 4) - 0.5;
        const px = ratio * w * 0.85;
        const py = Math.pow(ratio * 2, 2) * (h * 0.07) - h * 0.04 + Math.sin(timeSec * 3 + i) * 2.5;
        const r = i === 2 ? w * 0.095 : w * 0.075;
        ctx.fillStyle = colors[i];
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2 + timeSec * 0.5;
          ctx.beginPath();
          ctx.arc(px + Math.cos(a) * r * 0.65, py + Math.sin(a) * r * 0.65, r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(px, py, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      [-1, 1].forEach((side) => {
        const ck = side < 0 ? leftCheek : rightCheek;
        ctx.fillStyle = 'rgba(244, 114, 182, 0.34)';
        ctx.beginPath();
        ctx.ellipse(ck.x, ck.y, w * 0.1, w * 0.065, angle, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }

    case 'shades': {
      ctx.save();
      ctx.translate(midEye.x, midEye.y);
      ctx.rotate(angle);

      const frameW = Math.min(w * 0.94, eyeDist * 2.02);
      const gap = frameW * 0.1;
      const lensW = (frameW - gap) * 0.5;
      const lensH = lensW * 0.6;

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = Math.max(2.5, w * 0.02);
      ctx.beginPath();
      ctx.moveTo(-gap * 0.65, -lensH * 0.15);
      ctx.lineTo(gap * 0.65, -lensH * 0.15);
      ctx.stroke();

      [-1, 1].forEach((side) => {
        const lx = side * (gap * 0.5 + lensW * 0.5);
        const grad = ctx.createLinearGradient(lx - lensW / 2, -lensH / 2, lx + lensW / 2, lensH / 2);
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(0.55, '#1e293b');
        grad.addColorStop(1, '#312e81');
        ctx.fillStyle = grad;
        ctx.beginPath();
        drawRoundedRectPath(ctx, lx - lensW / 2, -lensH / 2, lensW, lensH, [5, 5, lensW * 0.34, lensW * 0.34]);
        ctx.fill();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = Math.max(2, w * 0.018);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
        ctx.lineWidth = Math.max(1.5, w * 0.012);
        ctx.beginPath();
        ctx.moveTo(lx - lensW * 0.25, -lensH * 0.25);
        ctx.lineTo(lx + lensW * 0.05, lensH * 0.25);
        ctx.stroke();
      });
      ctx.restore();
      break;
    }

    case 'love': {
      const pulse = 1 + Math.sin(timeSec * 5) * 0.08 + smile * 0.1;
      const heartSize = eyeDist * 0.48 * pulse;
      [leftEye, rightEye].forEach((pt) => {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(angle);
        drawVectorHeart(ctx, 0, 0, heartSize, '#f43f5e');
        drawVectorHeart(ctx, -heartSize * 0.12, -heartSize * 0.1, heartSize * 0.3, 'rgba(255,255,255,0.45)');
        ctx.restore();
      });

      [-1, 1].forEach((side) => {
        const ck = side < 0 ? leftCheek : rightCheek;
        ctx.fillStyle = 'rgba(244, 63, 94, 0.3)';
        ctx.beginPath();
        ctx.ellipse(ck.x, ck.y, w * 0.095, w * 0.058, angle, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }

    case 'cyber_visor': {
      ctx.save();
      ctx.translate(midEye.x, midEye.y);
      ctx.rotate(angle);

      const vw = Math.min(w * 0.96, eyeDist * 2.04);
      const vh = eyeDist * 0.52;
      const grad = ctx.createLinearGradient(-vw / 2, 0, vw / 2, 0);
      grad.addColorStop(0, 'rgba(6, 182, 212, 0.72)');
      grad.addColorStop(0.5, 'rgba(168, 85, 247, 0.78)');
      grad.addColorStop(1, 'rgba(236, 72, 153, 0.72)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-vw * 0.5, -vh * 0.45);
      ctx.lineTo(vw * 0.5, -vh * 0.45);
      ctx.lineTo(vw * 0.42, vh * 0.55);
      ctx.lineTo(-vw * 0.42, vh * 0.55);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = Math.max(5, w * 0.026);
      ctx.stroke();

      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = Math.max(2, w * 0.013);
      ctx.stroke();

      const scanX = Math.sin(timeSec * 4) * (vw * 0.35);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(scanX, -vh * 0.4);
      ctx.lineTo(scanX, vh * 0.5);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'angel': {
      const hover = Math.sin(timeSec * 3) * (h * 0.02);
      ctx.save();
      ctx.translate(forehead.x, forehead.y - h * 0.16 + hover);
      ctx.rotate(angle);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.32)';
      ctx.lineWidth = Math.max(10, w * 0.085);
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.38, w * 0.11, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(4, w * 0.045);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, w * 0.012);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'devil': {
      ctx.save();
      ctx.translate(forehead.x, forehead.y);
      ctx.rotate(angle);
      [-1, 1].forEach((side) => {
        ctx.save();
        ctx.translate(side * w * 0.26, 0);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(-w * 0.08 * side, 0);
        ctx.quadraticCurveTo(side * w * 0.18, -h * 0.14, side * w * 0.06, -h * 0.30);
        ctx.quadraticCurveTo(side * w * 0.05, -h * 0.12, side * w * 0.07, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
        ctx.lineWidth = Math.max(3, w * 0.02);
        ctx.stroke();
        ctx.restore();
      });
      ctx.restore();
      break;
    }

    case 'mustache': {
      ctx.save();
      ctx.translate(nose.x * 0.42 + upperLip.x * 0.58, nose.y * 0.38 + upperLip.y * 0.62);
      ctx.rotate(angle);
      ctx.fillStyle = '#1f2937';
      const stacheScale = mouthW * 2.25;
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(0, -stacheScale * 0.02);
        ctx.bezierCurveTo(side * stacheScale * 0.08, -stacheScale * 0.09, side * stacheScale * 0.22, 0, side * stacheScale * 0.24, -stacheScale * 0.06);
        ctx.bezierCurveTo(side * stacheScale * 0.22, stacheScale * 0.06, side * stacheScale * 0.06, stacheScale * 0.05, 0, stacheScale * 0.02);
        ctx.fill();
      });
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = Math.max(2, w * 0.018);
      ctx.beginPath();
      ctx.arc(rightEye.x, rightEye.y, eyeDist * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'party': {
      ctx.save();
      ctx.translate(forehead.x, forehead.y - h * 0.03);
      ctx.rotate(angle + 0.12);
      const hatGrad = ctx.createLinearGradient(0, -h * 0.42, 0, 0);
      hatGrad.addColorStop(0, '#ec4899');
      hatGrad.addColorStop(0.5, '#8b5cf6');
      hatGrad.addColorStop(1, '#3b82f6');
      ctx.fillStyle = hatGrad;
      ctx.beginPath();
      ctx.moveTo(-w * 0.20, 0);
      ctx.lineTo(0, -h * 0.44);
      ctx.lineTo(w * 0.20, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, -h * 0.45, w * 0.065, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const sparkSprite = getEmojiSprite('✨');
      const partySprite = getEmojiSprite('🎉');
      const sSize = Math.round(w * (0.16 + smile * 0.04));
      const sparkOffsets = [[-0.55, -0.1], [0.55, -0.15], [-0.45, 0.45], [0.5, 0.4]];
      sparkOffsets.forEach(([ox, oy], idx) => {
        const bounce = Math.sin(timeSec * 4.5 + idx) * 6;
        const spr = idx % 2 === 0 ? sparkSprite : partySprite;
        if (spr) {
          ctx.drawImage(spr, cx + ox * w - sSize * 0.5, forehead.y + oy * h + bounce - sSize * 0.5, sSize, sSize);
        }
      });
      break;
    }

    default:
      break;
  }

  ctx.restore();
}

export default function SnapCameraModal({
  isOpen,
  onClose,
  onSendSnap,
  onFallbackGallery,
  partnerName = '',
  mode = 'chat' // 'chat' | 'vibe'
}) {
  const isVibeMode = mode === 'vibe';
  const videoRef = useRef(null);
  const arCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const detectorTimerRef = useRef(null);
  const smoothedFacesRef = useRef([]);

  // Camera controls
  const [facingMode, setFacingMode] = useState('user'); // 'user' | 'environment'
  const [flashEnabled, setFlashEnabled] = useState(false);
  const flashEnabledRef = useRef(false);
  const [flashBurst, setFlashBurst] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [cameraError, setCameraError] = useState('');
  const [isInitializing, setIsInitializing] = useState(true);

  // Filters state (Color lens + Multi-face AR filters)
  const [colorFilterId, setColorFilterId] = useState('normal');
  const [multiStackMode, setMultiStackMode] = useState(false);
  const [activeFaceFilters, setActiveFaceFilters] = useState(['dog']);
  const activeFaceFiltersRef = useRef(['dog']);
  const [detectedCount, setDetectedCount] = useState(0);
  const [trackerStatus, setTrackerStatus] = useState('loading');

  useEffect(() => {
    flashEnabledRef.current = flashEnabled;
  }, [flashEnabled]);

  useEffect(() => {
    activeFaceFiltersRef.current = activeFaceFilters;
  }, [activeFaceFilters]);

  // Captured Snap Preview State (100% Client-Side, ZERO Server/DB)
  const [capturedSnap, setCapturedSnap] = useState(null);
  const [snapCaption, setSnapCaption] = useState('');
  const [showCaptionInput, setShowCaptionInput] = useState(false);
  const [sendMode, setSendMode] = useState('normal'); // 'normal' | 'once' | 'twice' | 'dust'
  const [savedNotice, setSavedNotice] = useState('');
  const [isSendingSnap, setIsSendingSnap] = useState(false);

  const stopCameraStream = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (detectorTimerRef.current) {
      clearTimeout(detectorTimerRef.current);
      detectorTimerRef.current = null;
    }
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((track) => {
          try { track.stop(); } catch (_) {}
        });
      } catch (_) {}
      streamRef.current = null;
    }
    if (videoRef.current) {
      try { videoRef.current.srcObject = null; } catch (_) {}
    }
  }, []);

  const handleCloseModal = useCallback(() => {
    stopCameraStream();
    setCapturedSnap(null);
    setSnapCaption('');
    setShowCaptionInput(false);
    setSavedNotice('');
    onClose?.();
  }, [stopCameraStream, onClose]);

  useBackHandler(() => {
    if (capturedSnap) {
      setCapturedSnap(null);
      setSnapCaption('');
      setShowCaptionInput(false);
    } else {
      handleCloseModal();
    }
  }, isOpen);

  const handleSelectFaceFilter = (filterId) => {
    if (filterId === 'none') {
      setActiveFaceFilters(['none']);
      return;
    }
    if (!multiStackMode) {
      setActiveFaceFilters([filterId]);
      return;
    }
    setActiveFaceFilters((prev) => {
      const cleaned = prev.filter((f) => f !== 'none');
      if (cleaned.includes(filterId)) {
        const next = cleaned.filter((f) => f !== filterId);
        return next.length > 0 ? next : ['none'];
      }
      return [...cleaned, filterId];
    });
  };

  // Start live camera feed (GPU-accelerated <video> preview, adaptive resolution)
  const startCamera = useCallback(async () => {
    if (!isOpen) return;
    stopCameraStream();
    setIsInitializing(true);
    setCameraError('');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera is not supported in this browser/context. Choose a photo from Gallery below.');
      setIsInitializing(false);
      return;
    }

    try {
      const isCompactMobile = typeof window !== 'undefined' && window.innerWidth < 800;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: isCompactMobile ? 960 : 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 60 }
        },
        audio: false
      });

      streamRef.current = stream;

      if (facingMode === 'environment' && flashEnabledRef.current) {
        const track = stream.getVideoTracks()[0];
        if (track && typeof track.applyConstraints === 'function') {
          track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {});
        }
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setIsInitializing(false);
    } catch (err) {
      console.warn('SnapCamera getUserMedia error:', err);
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Camera permission denied. Allow camera access in browser settings or pick from Gallery.'
          : 'Could not start live camera on this device. You can still pick a photo from Gallery below.'
      );
      setIsInitializing(false);
    }
  }, [isOpen, facingMode, stopCameraStream]);

  // Apply rear torch toggle directly on active track WITHOUT restarting getUserMedia (0ms lag!)
  useEffect(() => {
    const stream = streamRef.current;
    if (!stream || facingMode !== 'environment') return;
    const track = stream.getVideoTracks()[0];
    if (track && typeof track.applyConstraints === 'function') {
      track.applyConstraints({ advanced: [{ torch: flashEnabled }] }).catch(() => {});
    }
  }, [flashEnabled, facingMode]);

  useEffect(() => {
    if (isOpen && !capturedSnap) {
      startCamera();
    } else if (!isOpen) {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [isOpen, capturedSnap, startCamera, stopCameraStream]);

  const hasActiveAR = activeFaceFilters.some((f) => f !== 'none');

  // High-Accuracy Neural Multi-Face Landmark Tracking Loop (MediaPipe FaceLandmarker)
  useEffect(() => {
    if (!isOpen || capturedSnap || cameraError || !hasActiveAR) {
      smoothedFacesRef.current = [];
      setDetectedCount(0);
      return;
    }

    let cancelled = false;
    let missStreak = 0;
    let mediaPipeFailed = false;
    let nativeDetector = null;
    let detectIntervalMs = 34;

    smoothedFacesRef.current = [];
    setDetectedCount(0);
    setTrackerStatus('loading');
    getSnapFaceLandmarker()
      .then(() => {
        if (!cancelled) setTrackerStatus('ready');
      })
      .catch(() => {
        mediaPipeFailed = true;
        if (typeof window !== 'undefined' && 'FaceDetector' in window) {
          try {
            nativeDetector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 4 });
            if (!cancelled) setTrackerStatus('ready');
          } catch (_) {
            nativeDetector = null;
            if (!cancelled) setTrackerStatus('error');
          }
        } else if (!cancelled) {
          setTrackerStatus('error');
        }
      });

    const scheduleNext = (delayMs = detectIntervalMs) => {
      if (cancelled) return;
      detectorTimerRef.current = setTimeout(runDetection, delayMs);
    };

    const runDetection = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) {
        scheduleNext(150);
        return;
      }

      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        scheduleNext(80);
        return;
      }

      const tStart = performance.now();
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const isMirror = facingMode === 'user';
        let nextFaces = [];

        if (!mediaPipeFailed) {
          try {
            nextFaces = await detectMediaPipeFaces(video, {
              mirror: isMirror,
              aspectRatio: vw / Math.max(1, vh)
            });
            if (!cancelled) setTrackerStatus('ready');
          } catch (_) {
            mediaPipeFailed = true;
            if (typeof window !== 'undefined' && 'FaceDetector' in window) {
              try {
                nativeDetector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 4 });
              } catch (_) {}
            }
          }
        }

        if (mediaPipeFailed && nativeDetector) {
          try {
            const rawFaces = await nativeDetector.detect(video);
            if (Array.isArray(rawFaces) && rawFaces.length > 0) {
              nextFaces = rawFaces.map((f) => {
                const bb = f.boundingBox;
                let nx = bb.x / vw;
                const ny = bb.y / vh;
                const nw = bb.width / vw;
                const nh = bb.height / vh;
                if (isMirror) nx = 1 - (nx + nw);

                let leftEye = { x: nx + nw * 0.32, y: ny + nh * 0.38 };
                let rightEye = { x: nx + nw * 0.68, y: ny + nh * 0.38 };
                let nose = { x: nx + nw * 0.5, y: ny + nh * 0.56 };
                let mouth = { x: nx + nw * 0.5, y: ny + nh * 0.76 };

                if (Array.isArray(f.landmarks)) {
                  const eyes = [];
                  for (const lm of f.landmarks) {
                    if (!lm.locations || !lm.locations[0]) continue;
                    let lx = lm.locations[0].x / vw;
                    const ly = lm.locations[0].y / vh;
                    if (isMirror) lx = 1 - lx;
                    if (lm.type === 'eye') eyes.push({ x: lx, y: ly });
                    else if (lm.type === 'nose') nose = { x: lx, y: ly };
                    else if (lm.type === 'mouth') mouth = { x: lx, y: ly };
                  }
                  if (eyes.length >= 2) {
                    eyes.sort((a, b) => a.x - b.x);
                    leftEye = eyes[0];
                    rightEye = eyes[1];
                  }
                }
                return {
                  nx, ny, nw, nh,
                  forehead: { x: nx + nw * 0.5, y: ny },
                  chin: { x: nx + nw * 0.5, y: ny + nh },
                  leftTemple: { x: nx, y: ny + nh * 0.4 },
                  rightTemple: { x: nx + nw, y: ny + nh * 0.4 },
                  leftCheek: { x: nx + nw * 0.25, y: ny + nh * 0.62 },
                  rightCheek: { x: nx + nw * 0.75, y: ny + nh * 0.62 },
                  leftEye, rightEye, nose,
                  noseBridge: { x: (leftEye.x + rightEye.x) * 0.5, y: (leftEye.y + rightEye.y) * 0.5 },
                  upperLip: mouth, lowerLip: mouth, mouth,
                  mouthOpen: 0, smile: 0, yaw: 0
                };
              });
            }
          } catch (_) {}
        }

        const prev = smoothedFacesRef.current || [];
        if (nextFaces.length > 0) {
          missStreak = 0;
          smoothedFacesRef.current = matchAndSmoothFaces(prev, nextFaces);
          setDetectedCount(nextFaces.length);
        } else {
          missStreak++;
          // Allow 3 missed frames (~100ms) so fast blinks never flicker, then clear cleanly (zero phantom masks)
          if (missStreak >= 3) {
            smoothedFacesRef.current = [];
            setDetectedCount(0);
          }
        }
      } finally {
        const elapsed = performance.now() - tStart;
        // Dynamically adapt frame budget for lower-end Android devices
        detectIntervalMs = elapsed > 28 ? Math.min(68, Math.round(elapsed * 1.4)) : 32;
        scheduleNext(detectIntervalMs);
      }
    };

    detectorTimerRef.current = setTimeout(runDetection, 30);
    return () => {
      cancelled = true;
      if (detectorTimerRef.current) {
        clearTimeout(detectorTimerRef.current);
        detectorTimerRef.current = null;
      }
    };
  }, [isOpen, capturedSnap, cameraError, facingMode, hasActiveAR]);

  // Lightweight Transparent AR Overlay Render Loop (GPU <video> handles the video & color filter with 0ms CPU!)
  useEffect(() => {
    const arCanvas = arCanvasRef.current;
    if (!isOpen || capturedSnap || cameraError || !hasActiveAR) {
      if (arCanvas) {
        const actx = arCanvas.getContext('2d');
        if (actx) actx.clearRect(0, 0, arCanvas.width, arCanvas.height);
      }
      return;
    }

    const startMs = performance.now();
    let stopped = false;

    const drawOverlayFrame = (nowMs) => {
      if (stopped) return;
      if (typeof document !== 'undefined' && document.hidden) {
        rafRef.current = null;
        return;
      }

      const arFilters = (activeFaceFiltersRef.current || []).filter((f) => f !== 'none');
      const video = videoRef.current;
      const canvas = arCanvasRef.current;
      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
        // Size AR canvas directly to container CSS pixels and map via exact object-fit: cover matrix
        const cw = Math.max(240, canvas.clientWidth || video.clientWidth || video.videoWidth);
        const ch = Math.max(240, canvas.clientHeight || video.clientHeight || video.videoHeight);
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, cw, ch);
          const facesToRender = smoothedFacesRef.current || [];
          if (facesToRender.length > 0) {
            const coverBox = computeCoverBox(video.videoWidth, video.videoHeight, cw, ch);
            const timeSec = (nowMs - startMs) / 1000;
            for (const face of facesToRender) {
              for (const fid of arFilters) {
                drawFaceFilterOverlay(ctx, fid, face, cw, ch, timeSec, coverBox);
              }
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(drawOverlayFrame);
    };

    const handleVisChange = () => {
      if (!document.hidden && !stopped && !rafRef.current) {
        rafRef.current = requestAnimationFrame(drawOverlayFrame);
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisChange);
    }

    rafRef.current = requestAnimationFrame(drawOverlayFrame);
    return () => {
      stopped = true;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisChange);
      }
    };
  }, [isOpen, capturedSnap, cameraError, hasActiveAR]);

  // Capture current composite frame ONCE onto an offscreen canvas at full clarity
  const handleCaptureSnap = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return;

    const colorFilter = COLOR_FILTERS.find((c) => c.id === colorFilterId) || COLOR_FILTERS[0];
    const arFilters = activeFaceFilters.filter((f) => f !== 'none');

    const finalizeCapture = () => {
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = vw;
        outCanvas.height = vh;
        const ctx = outCanvas.getContext('2d');
        if (!ctx) return;

        ctx.save();
        ctx.filter = colorFilter.css || 'none';
        const cropW = vw / zoomLevel;
        const cropH = vh / zoomLevel;
        const sx = (vw - cropW) / 2;
        const sy = (vh - cropH) / 2;

        if (facingMode === 'user') {
          ctx.translate(vw, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, vw, vh);
        ctx.restore();

        if (colorFilter.tint) {
          ctx.fillStyle = colorFilter.tint;
          ctx.fillRect(0, 0, vw, vh);
        }

        if (arFilters.length > 0 && smoothedFacesRef.current.length > 0) {
          for (const rawFace of smoothedFacesRef.current) {
            const zoomedFace = scaleFaceForZoom(rawFace, zoomLevel);
            for (const fid of arFilters) {
              drawFaceFilterOverlay(ctx, fid, zoomedFace, vw, vh, 0.5);
            }
          }
        }

        const dataUrl = outCanvas.toDataURL('image/jpeg', 0.92);
        setCapturedSnap({ dataUrl, width: vw, height: vh });
        setSavedNotice('');
        stopCameraStream();
      } catch (err) {
        console.warn('Snap capture failed:', err);
      }
    };

    if (flashEnabled && facingMode === 'user') {
      setFlashBurst(true);
      setTimeout(() => {
        finalizeCapture();
        setTimeout(() => setFlashBurst(false), 180);
      }, 120);
    } else {
      finalizeCapture();
    }
  }, [colorFilterId, activeFaceFilters, zoomLevel, facingMode, flashEnabled, stopCameraStream]);

  // Render Snap + Optional Snapchat Caption Strip into a final DataURL cleanly on device
  const buildFinalSnapDataUrl = useCallback(async () => {
    if (!capturedSnap?.dataUrl) return '';
    if (!snapCaption || !snapCaption.trim()) {
      return capturedSnap.dataUrl;
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);

        const stripH = Math.max(46, Math.round(c.height * 0.085));
        const stripY = Math.round(c.height * 0.72);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
        ctx.fillRect(0, stripY - stripH / 2, c.width, stripH);

        const fontSize = Math.max(20, Math.round(stripH * 0.48));
        ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(snapCaption.trim(), c.width / 2, stripY, c.width - 40);

        resolve(c.toDataURL('image/jpeg', 0.92));
      };
      img.onerror = () => resolve(capturedSnap.dataUrl);
      img.src = capturedSnap.dataUrl;
    });
  }, [capturedSnap, snapCaption]);

  // SAVE TO DEVICE ONLY (0 bytes sent to MongoDB or server!)
  const handleSaveToDevice = async () => {
    try {
      const finalUrl = await buildFinalSnapDataUrl();
      if (!finalUrl) return;

      const fileName = `PulseSnap_${Date.now()}.jpg`;
      const link = document.createElement('a');
      link.href = finalUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setSavedNotice('✅ Saved to your device (0 bytes sent to server/DB)');
      setTimeout(() => setSavedNotice(''), 3500);
    } catch (err) {
      console.warn('Save to device failed:', err);
      setSavedNotice('⚠️ Could not save file automatically.');
    }
  };

  // SEND SNAP TO ACTIVE CHAT (through existing E2EE pipeline)
  const handleSendToChat = async () => {
    if (isSendingSnap || !onSendSnap) return;
    setIsSendingSnap(true);
    try {
      const finalUrl = await buildFinalSnapDataUrl();
      const res = await fetch(finalUrl);
      const blob = await res.blob();
      const fileName = `PulseSnap_${Date.now()}.jpg`;
      const file = new File([blob], fileName, { type: 'image/jpeg' });

      const isDust = sendMode === 'dust';
      const isTwice = sendMode === 'twice';
      const isOnce = sendMode === 'once';

      stopCameraStream();
      setCapturedSnap(null);
      setSnapCaption('');
      setShowCaptionInput(false);

      onSendSnap({
        mediaUrl: finalUrl,
        rawFile: file,
        type: 'image',
        isViewOnce: isOnce || isTwice || isDust,
        isViewTwice: isTwice,
        viewLimit: isTwice ? 2 : (isOnce ? 1 : null),
        isFogSnap: isDust,
        isDustImage: isDust,
        fogSnapDuration: 10,
        fileName,
        fileSize: `${Math.max(1, Math.round(blob.size / 1024))} KB`,
        rawSizeBytes: blob.size
      });
    } finally {
      setIsSendingSnap(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const currentColor = COLOR_FILTERS.find((c) => c.id === colorFilterId) || COLOR_FILTERS[0];
  const mirrorTransform = `${facingMode === 'user' ? 'scaleX(-1) ' : ''}scale(${zoomLevel}) translateZ(0)`;

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100001,
        background: '#000000',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        userSelect: 'none',
        overflow: 'hidden',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}
    >
      {/* Front-Camera White Screen Flash Overlay */}
      {flashBurst && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: '#ffffff',
            zIndex: 100020,
            pointerEvents: 'none'
          }}
        />
      )}

      {/* VIEW A: GPU-ACCELERATED LIVE SNAPCHAT CAMERA + MULTI-FACE AR OVERLAY */}
      {!capturedSnap ? (
        <div style={{ position: 'relative', flex: 1, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#09090b', overflow: 'hidden' }}>
          {/* GPU Hardware Video Surface (Zero CPU frame copy during live preview) */}
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: currentColor.css || 'none',
              transform: mirrorTransform,
              willChange: 'transform, filter',
              display: cameraError ? 'none' : 'block'
            }}
          />

          {/* Lightweight GPU Tint Layer */}
          {!cameraError && currentColor.tint && (
            <div style={{
              position: 'absolute',
              inset: 0,
              background: currentColor.tint,
              pointerEvents: 'none',
              zIndex: 4
            }} />
          )}

          {/* Transparent Multi-Face AR Overlay Canvas (0ms CPU idle when no AR filter active) */}
          <canvas
            ref={arCanvasRef}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              transform: `scale(${zoomLevel}) translateZ(0)`,
              pointerEvents: 'none',
              zIndex: 6,
              display: (!cameraError && hasActiveAR) ? 'block' : 'none'
            }}
          />

          {/* Initializing Indicator */}
          {isInitializing && !cameraError && (
            <div style={{ position: 'absolute', zIndex: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', color: '#e2e8f0' }}>
              <Camera size={38} className="animate-pulse" color="#facc15" />
              <span style={{ fontSize: '0.88rem', fontWeight: 700 }}>Starting Snap Camera...</span>
            </div>
          )}

          {/* Permission / No Camera Fallback Card */}
          {cameraError && (
            <div style={{
              position: 'relative',
              zIndex: 15,
              maxWidth: '340px',
              padding: '24px',
              borderRadius: '22px',
              background: 'rgba(24, 24, 27, 0.92)',
              border: '1px solid rgba(255,255,255,0.14)',
              textAlign: 'center',
              color: '#fff',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              margin: '0 16px'
            }}>
              <Camera size={40} color="#facc15" style={{ margin: '0 auto' }} />
              <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>Camera Unavailable</div>
              <div style={{ fontSize: '0.82rem', color: '#a1a1aa', lineHeight: 1.45 }}>{cameraError}</div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={startCamera}
                  style={{
                    flex: 1,
                    padding: '10px',
                    borderRadius: '14px',
                    border: '1px solid rgba(255,255,255,0.2)',
                    background: 'rgba(255,255,255,0.1)',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isVibeMode) handleCloseModal();
                    onFallbackGallery?.();
                  }}
                  style={{
                    flex: 1,
                    padding: '10px',
                    borderRadius: '14px',
                    border: 'none',
                    background: '#facc15',
                    color: '#000',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  Gallery
                </button>
              </div>
            </div>
          )}

          {/* Top Controls Overlay */}
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px 16px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(180deg, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0) 100%)',
            zIndex: 20
          }}>
            <button
              type="button"
              onClick={handleCloseModal}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(0,0,0,0.45)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
              title="Close Camera"
            >
              <X size={22} />
            </button>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(0,0,0,0.5)',
              padding: '6px 12px',
              borderRadius: '20px',
              border: '1px solid rgba(255,255,255,0.14)',
              fontSize: '0.75rem',
              fontWeight: 700,
              color: '#fff'
            }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: detectedCount > 0 ? '#22c55e' : '#facc15' }} />
              <span>
                {!hasActiveAR
                  ? 'Snap Lens'
                  : detectedCount > 0
                    ? `${detectedCount} Face${detectedCount > 1 ? 's' : ''} Tracked`
                    : trackerStatus === 'loading'
                      ? 'Loading Face AI...'
                      : 'Point at Face'}
              </span>
              {activeFaceFilters.filter((f) => f !== 'none').length > 1 && (
                <span style={{ background: '#facc15', color: '#000', borderRadius: '10px', padding: '1px 6px', fontSize: '0.68rem', fontWeight: 900 }}>
                  {activeFaceFilters.filter((f) => f !== 'none').length}x Stack
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1))}
                style={{
                  height: '38px',
                  minWidth: '38px',
                  padding: '0 8px',
                  borderRadius: '19px',
                  border: 'none',
                  background: zoomLevel > 1 ? '#facc15' : 'rgba(0,0,0,0.45)',
                  color: zoomLevel > 1 ? '#000' : '#fff',
                  fontWeight: 800,
                  fontSize: '0.75rem',
                  cursor: 'pointer'
                }}
                title="Zoom"
              >
                {zoomLevel}x
              </button>
              <button
                type="button"
                onClick={() => setFlashEnabled((f) => !f)}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  border: 'none',
                  background: flashEnabled ? '#facc15' : 'rgba(0,0,0,0.45)',
                  color: flashEnabled ? '#000' : '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
                title="Flash"
              >
                {flashEnabled ? <Zap size={18} /> : <ZapOff size={18} />}
              </button>
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(0,0,0,0.45)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
                title="Flip Camera"
              >
                <RefreshCw size={18} />
              </button>
            </div>
          </div>

          {/* Bottom Controls: Multi-Filter Mode + Color Filters + AR Lens Carousel + Shutter */}
          <div style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            padding: '18px 12px calc(18px + env(safe-area-inset-bottom, 0px)) 12px',
            background: 'linear-gradient(0deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.5) 60%, rgba(0,0,0,0) 100%)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            zIndex: 20
          }}>
            {/* Color Filter Strip + Multi-Stack Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflowX: 'auto', paddingBottom: '2px', scrollbarWidth: 'none' }}>
              <button
                type="button"
                onClick={() => setMultiStackMode((v) => !v)}
                style={{
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '5px 11px',
                  borderRadius: '16px',
                  border: multiStackMode ? '1.5px solid #facc15' : '1px solid rgba(255,255,255,0.2)',
                  background: multiStackMode ? 'rgba(250, 204, 21, 0.25)' : 'rgba(255,255,255,0.1)',
                  color: multiStackMode ? '#fde047' : '#e2e8f0',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
                title="Layer multiple AR face filters together"
              >
                <Layers size={13} />
                <span>{multiStackMode ? 'Multi-AR ON' : 'Multi-AR'}</span>
              </button>

              {COLOR_FILTERS.map((cf) => {
                const active = colorFilterId === cf.id;
                return (
                  <button
                    key={cf.id}
                    type="button"
                    onClick={() => setColorFilterId(cf.id)}
                    style={{
                      flexShrink: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '5px 11px',
                      borderRadius: '16px',
                      border: active ? '1.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.14)',
                      background: active ? 'rgba(56, 189, 248, 0.26)' : 'rgba(255,255,255,0.08)',
                      color: active ? '#ffffff' : '#cbd5e1',
                      fontSize: '0.72rem',
                      fontWeight: active ? 800 : 600,
                      cursor: 'pointer'
                    }}
                  >
                    <span>{cf.badge}</span>
                    <span>{cf.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Snapchat AR Face Filter Lenses Carousel */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflowX: 'auto', padding: '4px 4px', scrollbarWidth: 'none' }}>
              {FACE_FILTERS.map((ff) => {
                const isActive = activeFaceFilters.includes(ff.id);
                return (
                  <button
                    key={ff.id}
                    type="button"
                    onClick={() => handleSelectFaceFilter(ff.id)}
                    style={{
                      flexShrink: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '2px'
                    }}
                  >
                    <div style={{
                      width: '52px',
                      height: '52px',
                      borderRadius: '50%',
                      background: isActive ? 'rgba(250, 204, 21, 0.28)' : 'rgba(255, 255, 255, 0.14)',
                      border: isActive ? '2.5px solid #facc15' : '1.5px solid rgba(255,255,255,0.25)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.45rem',
                      transform: isActive ? 'scale(1.08)' : 'scale(1)',
                      transition: 'transform 0.14s ease',
                      boxShadow: isActive ? '0 0 16px rgba(250, 204, 21, 0.5)' : 'none'
                    }}>
                      {ff.emoji}
                    </div>
                    <span style={{
                      fontSize: '0.67rem',
                      fontWeight: isActive ? 800 : 600,
                      color: isActive ? '#facc15' : '#e2e8f0',
                      whiteSpace: 'nowrap'
                    }}>
                      {ff.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Shutter Row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', paddingTop: '4px' }}>
              <button
                type="button"
                onClick={() => {
                  if (!isVibeMode) handleCloseModal();
                  onFallbackGallery?.();
                }}
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '14px',
                  border: '1.5px solid rgba(255,255,255,0.28)',
                  background: 'rgba(255,255,255,0.12)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
                title="Choose from Gallery"
              >
                <ImageIcon size={20} />
              </button>

              <button
                type="button"
                onClick={handleCaptureSnap}
                disabled={Boolean(cameraError) || isInitializing}
                style={{
                  width: '74px',
                  height: '74px',
                  borderRadius: '50%',
                  border: '5px solid #ffffff',
                  background: 'rgba(255, 255, 255, 0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: (cameraError || isInitializing) ? 'not-allowed' : 'pointer',
                  boxShadow: '0 0 24px rgba(0, 0, 0, 0.55)',
                  transition: 'transform 0.12s ease',
                  opacity: (cameraError || isInitializing) ? 0.5 : 1
                }}
                onMouseDown={(e) => { if (!cameraError && !isInitializing) e.currentTarget.style.transform = 'scale(0.92)'; }}
                onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                title="Capture Snap"
              >
                <div style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: '#ffffff'
                }} />
              </button>

              <div style={{
                width: '44px',
                height: '44px',
                borderRadius: '14px',
                border: '1px solid rgba(255,255,255,0.16)',
                background: 'rgba(255,255,255,0.08)',
                color: '#fff',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.68rem',
                fontWeight: 700
              }}>
                <span>{currentColor.badge}</span>
                <span style={{ fontSize: '0.58rem', opacity: 0.85 }}>{currentColor.name.split(' ')[0]}</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* VIEW B: CAPTURED SNAP EDIT + SAVE TO DEVICE (0 DB/SERVER) + SEND TO CHAT */
        <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#0b141a' }}>
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px 14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 100%)',
            zIndex: 25
          }}>
            <button
              type="button"
              onClick={() => {
                setCapturedSnap(null);
                setSnapCaption('');
                setShowCaptionInput(false);
                setSavedNotice('');
              }}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(255,255,255,0.14)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
              title="Retake"
            >
              <X size={22} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setShowCaptionInput((v) => !v)}
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  border: showCaptionInput ? '2px solid #facc15' : 'none',
                  background: showCaptionInput ? 'rgba(250, 204, 21, 0.25)' : 'rgba(255,255,255,0.14)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
                title="Add Caption"
              >
                <Type size={19} />
              </button>

              <button
                type="button"
                onClick={handleSaveToDevice}
                style={{
                  height: '40px',
                  padding: '0 14px',
                  borderRadius: '20px',
                  border: '1px solid rgba(255,255,255,0.22)',
                  background: 'rgba(15, 23, 42, 0.85)',
                  color: '#fff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
                title="Save Photo Directly to Your Device (Zero Server/DB)"
              >
                <Download size={17} color="#facc15" />
                <span>Save</span>
              </button>
            </div>
          </div>

          {savedNotice && (
            <div style={{
              position: 'absolute',
              top: '72px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(16, 185, 129, 0.94)',
              color: '#ffffff',
              padding: '8px 16px',
              borderRadius: '20px',
              fontSize: '0.78rem',
              fontWeight: 700,
              zIndex: 30,
              boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
              whiteSpace: 'nowrap'
            }}>
              {savedNotice}
            </div>
          )}

          <div style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
            overflow: 'hidden',
            padding: '12px'
          }}>
            <img
              src={capturedSnap.dataUrl}
              alt="Captured Snap"
              style={{
                maxWidth: '100%',
                maxHeight: '78vh',
                objectFit: 'contain',
                borderRadius: '16px',
                boxShadow: '0 12px 42px rgba(0,0,0,0.6)'
              }}
            />

            {(showCaptionInput || snapCaption.trim()) && (
              <div style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: '22%',
                background: 'rgba(0, 0, 0, 0.62)',
                padding: '8px 18px',
                display: 'flex',
                justifyContent: 'center',
                zIndex: 20
              }}>
                {showCaptionInput ? (
                  <input
                    type="text"
                    value={snapCaption}
                    onChange={(e) => setSnapCaption(e.target.value)}
                    placeholder="Add a caption..."
                    maxLength={80}
                    autoFocus
                    onBlur={() => { if (!snapCaption.trim()) setShowCaptionInput(false); }}
                    style={{
                      width: '100%',
                      maxWidth: '420px',
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      color: '#ffffff',
                      fontSize: '1rem',
                      fontWeight: 700,
                      textAlign: 'center'
                    }}
                  />
                ) : (
                  <span
                    onClick={() => setShowCaptionInput(true)}
                    style={{ color: '#fff', fontSize: '1rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    {snapCaption}
                  </span>
                )}
              </div>
            )}
          </div>

          <div style={{
            padding: '14px 18px calc(22px + env(safe-area-inset-bottom, 0px)) 18px',
            background: 'linear-gradient(0deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            zIndex: 25
          }}>
            {!isVibeMode ? (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: 'rgba(255,255,255,0.09)',
                padding: '5px 9px',
                borderRadius: '26px',
                border: '1px solid rgba(255,255,255,0.14)'
              }}>
                {[
                  { id: 'normal', label: '⚪', title: 'Standard Photo' },
                  { id: 'once', label: '①', title: 'View Once (1x)' },
                  { id: 'twice', label: '②', title: 'Twice View (2x)' },
                  { id: 'dust', label: '🌫️', title: 'Dust Image (10s Burn)' }
                ].map((m) => {
                  const active = sendMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSendMode(m.id)}
                      title={m.title}
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '50%',
                        border: active ? '2px solid #facc15' : '1px solid transparent',
                        background: active ? 'rgba(250, 204, 21, 0.25)' : 'transparent',
                        color: '#fff',
                        fontSize: '0.98rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCapturedSnap(null);
                  setSnapCaption('');
                  setShowCaptionInput(false);
                  setSavedNotice('');
                }}
                style={{
                  height: '44px',
                  padding: '0 16px',
                  borderRadius: '22px',
                  border: '1px solid rgba(255,255,255,0.22)',
                  background: 'rgba(255,255,255,0.1)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: 'pointer'
                }}
              >
                Retake
              </button>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={handleSendToChat}
                disabled={isSendingSnap}
                style={{
                  height: '48px',
                  padding: '0 20px',
                  borderRadius: '24px',
                  border: 'none',
                  background: '#facc15',
                  color: '#000000',
                  fontWeight: 900,
                  fontSize: '0.9rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: isSendingSnap ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 18px rgba(250, 204, 21, 0.45)',
                  opacity: isSendingSnap ? 0.7 : 1
                }}
              >
                <span>{isVibeMode ? 'Use for Vibe' : (partnerName ? 'Send' : 'Send Snap')}</span>
                <Send size={17} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
