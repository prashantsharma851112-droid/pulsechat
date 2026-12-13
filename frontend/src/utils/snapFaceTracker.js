/**
 * High-accuracy Neural Multi-Face Landmark Tracker powered by MediaPipe FaceLandmarker.
 * Tracks true 478 3D facial landmarks (forehead, eyes, nose bridge/tip, cheeks, mouth, jaw)
 * with zero skin-color false positives on hair, clothes, furniture, or backgrounds.
 */

let landmarkerPromise = null;
let cachedLandmarker = null;
let lastDetectTimestampMs = 0;

const LOCAL_WASM_PATH = '/mediapipe/wasm';
const LOCAL_MODEL_PATH = '/mediapipe/face_landmarker.task';

export async function getSnapFaceLandmarker() {
  if (cachedLandmarker) return cachedLandmarker;
  if (landmarkerPromise) return landmarkerPromise;

  landmarkerPromise = (async () => {
    const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');

    let fileset;
    try {
      fileset = await FilesetResolver.forVisionTasks(LOCAL_WASM_PATH);
    } catch (_) {
      fileset = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm'
      );
    }

    const baseOpts = {
      modelAssetPath: LOCAL_MODEL_PATH,
      delegate: 'GPU'
    };

    try {
      cachedLandmarker = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: baseOpts,
        runningMode: 'VIDEO',
        numFaces: 4,
        minFaceDetectionConfidence: 0.62,
        minFacePresenceConfidence: 0.62,
        minTrackingConfidence: 0.62,
        outputFaceBlendshapes: true
      });
    } catch (_) {
      // Fallback to CPU delegate on devices whose WebGL driver rejects float16 textures
      cachedLandmarker = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: LOCAL_MODEL_PATH,
          delegate: 'CPU'
        },
        runningMode: 'VIDEO',
        numFaces: 4,
        minFaceDetectionConfidence: 0.62,
        minFacePresenceConfidence: 0.62,
        minTrackingConfidence: 0.62,
        outputFaceBlendshapes: true
      });
    }

    return cachedLandmarker;
  })().catch((err) => {
    landmarkerPromise = null;
    throw err;
  });

  return landmarkerPromise;
}

function getBlendshapeScore(categories, name) {
  if (!Array.isArray(categories)) return 0;
  for (let i = 0; i < categories.length; i++) {
    if (categories[i].categoryName === name) {
      return Number(categories[i].score || 0);
    }
  }
  return 0;
}

function avgPoint(lmList, idxA, idxB, mirror) {
  const a = lmList[idxA];
  const b = lmList[idxB];
  if (!a || !b) return null;
  const x = ((a.x + b.x) * 0.5);
  return {
    x: mirror ? 1 - x : x,
    y: (a.y + b.y) * 0.5
  };
}

function toScreenPoint(lm, mirror) {
  if (!lm) return null;
  return {
    x: mirror ? 1 - lm.x : lm.x,
    y: lm.y
  };
}

/**
 * Run MediaPipe FaceLandmarker on a live HTMLVideoElement and return normalized screen-aligned faces.
 */
export async function detectMediaPipeFaces(videoEl, { mirror = true, aspectRatio = 1 } = {}) {
  const landmarker = await getSnapFaceLandmarker();
  if (!landmarker || !videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) {
    return [];
  }

  const nowMs = Math.round(performance.now());
  const ts = nowMs > lastDetectTimestampMs ? nowMs : lastDetectTimestampMs + 1;
  lastDetectTimestampMs = ts;

  const result = landmarker.detectForVideo(videoEl, ts);
  const allLandmarks = result?.faceLandmarks;
  if (!Array.isArray(allLandmarks) || allLandmarks.length === 0) {
    return [];
  }

  const blendshapesList = result?.faceBlendshapes || [];
  const faces = [];

  for (let i = 0; i < allLandmarks.length; i++) {
    const lms = allLandmarks[i];
    if (!Array.isArray(lms) || lms.length < 400) continue;

    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (let k = 0; k < lms.length; k++) {
      const px = mirror ? 1 - lms[k].x : lms[k].x;
      const py = lms[k].y;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    const nw = maxX - minX;
    const nh = maxY - minY;
    // Reject tiny degenerate detections
    if (nw < 0.045 || nh < 0.055) continue;

    // Eye iris centers (468 / 473 when 478-point iris enabled, else eye corner midpoints)
    const eyeRawA = lms[468] ? toScreenPoint(lms[468], mirror) : avgPoint(lms, 33, 133, mirror);
    const eyeRawB = lms[473] ? toScreenPoint(lms[473], mirror) : avgPoint(lms, 362, 263, mirror);
    if (!eyeRawA || !eyeRawB) continue;

    const [leftEye, rightEye] = eyeRawA.x <= eyeRawB.x ? [eyeRawA, eyeRawB] : [eyeRawB, eyeRawA];

    const templeA = toScreenPoint(lms[234], mirror);
    const templeB = toScreenPoint(lms[454], mirror);
    const [leftTemple, rightTemple] = (!templeA || !templeB)
      ? [{ x: minX, y: (leftEye.y + rightEye.y) * 0.5 }, { x: maxX, y: (leftEye.y + rightEye.y) * 0.5 }]
      : (templeA.x <= templeB.x ? [templeA, templeB] : [templeB, templeA]);

    const cheekA = toScreenPoint(lms[50], mirror);
    const cheekB = toScreenPoint(lms[280], mirror);
    const [leftCheek, rightCheek] = (!cheekA || !cheekB)
      ? [{ x: minX + nw * 0.25, y: minY + nh * 0.62 }, { x: maxX - nw * 0.25, y: minY + nh * 0.62 }]
      : (cheekA.x <= cheekB.x ? [cheekA, cheekB] : [cheekB, cheekA]);

    const forehead = toScreenPoint(lms[10], mirror) || { x: (minX + maxX) * 0.5, y: minY };
    const chin = toScreenPoint(lms[152], mirror) || { x: (minX + maxX) * 0.5, y: maxY };
    const nose = toScreenPoint(lms[4] || lms[1], mirror) || { x: (minX + maxX) * 0.5, y: minY + nh * 0.56 };
    const noseBridge = toScreenPoint(lms[168], mirror) || {
      x: (leftEye.x + rightEye.x) * 0.5,
      y: (leftEye.y + rightEye.y) * 0.5
    };
    const upperLip = toScreenPoint(lms[13], mirror) || { x: nose.x, y: minY + nh * 0.74 };
    const lowerLip = toScreenPoint(lms[14], mirror) || { x: nose.x, y: minY + nh * 0.78 };
    const mCornerA = toScreenPoint(lms[61], mirror);
    const mCornerB = toScreenPoint(lms[291], mirror);
    const [mouthLeft, mouthRight] = (!mCornerA || !mCornerB)
      ? [{ x: minX + nw * 0.34, y: upperLip.y }, { x: maxX - nw * 0.34, y: upperLip.y }]
      : (mCornerA.x <= mCornerB.x ? [mCornerA, mCornerB] : [mCornerB, mCornerA]);
    const mouth = {
      x: (upperLip.x + lowerLip.x) * 0.5,
      y: (upperLip.y + lowerLip.y) * 0.5
    };

    const cats = blendshapesList[i]?.categories;
    const jawOpenScore = getBlendshapeScore(cats, 'jawOpen');
    const smileLeft = getBlendshapeScore(cats, 'mouthSmileLeft');
    const smileRight = getBlendshapeScore(cats, 'mouthSmileRight');
    const smile = Math.min(1, (smileLeft + smileRight) * 0.5);

    const lipGap = Math.hypot((upperLip.x - lowerLip.x) * aspectRatio, upperLip.y - lowerLip.y);
    const eyeSpan = Math.max(0.02, Math.hypot((rightEye.x - leftEye.x) * aspectRatio, rightEye.y - leftEye.y));
    const mouthOpen = Math.max(jawOpenScore, Math.min(1, (lipGap / eyeSpan) * 1.45));

    const faceCenterX = (leftTemple.x + rightTemple.x) * 0.5;
    const halfFaceW = Math.max(0.015, (rightTemple.x - leftTemple.x) * 0.5);
    const yaw = Math.max(-0.85, Math.min(0.85, (nose.x - faceCenterX) / halfFaceW));

    faces.push({
      nx: minX,
      ny: minY,
      nw,
      nh,
      forehead,
      chin,
      leftTemple,
      rightTemple,
      leftCheek,
      rightCheek,
      leftEye,
      rightEye,
      nose,
      noseBridge,
      upperLip,
      lowerLip,
      mouthLeft,
      mouthRight,
      mouth,
      mouthOpen,
      smile,
      yaw
    });
  }

  return faces;
}

function lerpPoint(pPrev, pNext, t) {
  if (!pPrev) return pNext;
  return {
    x: pPrev.x + (pNext.x - pPrev.x) * t,
    y: pPrev.y + (pNext.y - pPrev.y) * t
  };
}

/**
 * Nearest-neighbor multi-face ID matching & adaptive exponential smoothing
 * so quick head turns stay responsive without jitter or face swapping.
 */
export function matchAndSmoothFaces(prevFaces, nextFaces) {
  if (!Array.isArray(nextFaces) || nextFaces.length === 0) return [];
  const usedPrev = new Set();

  return nextFaces.map((f) => {
    let bestIdx = -1;
    let bestDist = 0.22;
    for (let j = 0; j < prevFaces.length; j++) {
      if (usedPrev.has(j)) continue;
      const p = prevFaces[j];
      const d = Math.hypot((p.nose?.x ?? p.nx) - f.nose.x, (p.nose?.y ?? p.ny) - f.nose.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = j;
      }
    }

    if (bestIdx === -1) return f;
    usedPrev.add(bestIdx);
    const p = prevFaces[bestIdx];

    // Faster response when face moves/scales quickly, smooth damping when holding still
    const t = bestDist > 0.025 ? 0.78 : 0.62;
    const lerp = (a, b) => a + (b - a) * t;

    return {
      nx: lerp(p.nx, f.nx),
      ny: lerp(p.ny, f.ny),
      nw: lerp(p.nw, f.nw),
      nh: lerp(p.nh, f.nh),
      forehead: lerpPoint(p.forehead, f.forehead, t),
      chin: lerpPoint(p.chin, f.chin, t),
      leftTemple: lerpPoint(p.leftTemple, f.leftTemple, t),
      rightTemple: lerpPoint(p.rightTemple, f.rightTemple, t),
      leftCheek: lerpPoint(p.leftCheek, f.leftCheek, t),
      rightCheek: lerpPoint(p.rightCheek, f.rightCheek, t),
      leftEye: lerpPoint(p.leftEye, f.leftEye, t),
      rightEye: lerpPoint(p.rightEye, f.rightEye, t),
      nose: lerpPoint(p.nose, f.nose, t),
      noseBridge: lerpPoint(p.noseBridge, f.noseBridge, t),
      upperLip: lerpPoint(p.upperLip, f.upperLip, t),
      lowerLip: lerpPoint(p.lowerLip, f.lowerLip, t),
      mouthLeft: lerpPoint(p.mouthLeft, f.mouthLeft, t),
      mouthRight: lerpPoint(p.mouthRight, f.mouthRight, t),
      mouth: lerpPoint(p.mouth, f.mouth, t),
      mouthOpen: lerp(p.mouthOpen || 0, f.mouthOpen || 0),
      smile: lerp(p.smile || 0, f.smile || 0),
      yaw: lerp(p.yaw || 0, f.yaw || 0)
    };
  });
}
