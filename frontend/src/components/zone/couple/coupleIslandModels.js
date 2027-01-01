import * as THREE from 'three';

const createCurvedPalmLeafGeometry = (length = 3.2, width = 0.88) => {
  const segL = 7;
  const segW = 2;
  const geo = new THREE.PlaneGeometry(width, length, segW, segL);
  geo.translate(0, length * 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / length));
    const widthScale = Math.sin(Math.pow(t, 0.7) * Math.PI);
    const newX = x * (0.24 + 0.86 * widthScale);
    const droopZ = Math.pow(t, 1.85) * 1.4;
    const creaseZ = -Math.abs(x) * 0.16;
    pos.setXYZ(i, newX, y * 0.92 - t * t * 0.35, droopZ + creaseZ);
  }
  geo.computeVertexNormals();
  return geo;
};

const createHeartGemGeometry = () => {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.25);
  shape.bezierCurveTo(0.28, 0.55, 0.62, 0.22, 0.5, -0.15);
  shape.bezierCurveTo(0.4, -0.45, 0.12, -0.62, 0, -0.78);
  shape.bezierCurveTo(-0.12, -0.62, -0.4, -0.45, -0.5, -0.15);
  shape.bezierCurveTo(-0.62, 0.22, -0.28, 0.55, 0, 0.25);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 2,
    curveSegments: 14
  });
  geo.center();
  return geo;
};

const createNametagSprite = (nameText, variant = 'host', track) => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  const isPartner = variant === 'partner';
  const isOther = variant === 'other';
  ctx.fillStyle = isPartner
    ? 'rgba(157, 23, 77, 0.92)'
    : isOther
    ? 'rgba(88, 28, 135, 0.88)'
    : 'rgba(15, 23, 42, 0.9)';

  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(6, 6, 244, 52, 16);
  else ctx.rect(6, 6, 244, 52);
  ctx.fill();

  ctx.strokeStyle = isPartner ? '#f43f5e' : isOther ? '#a855f7' : '#38bdf8';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(nameText || 'Explorer').slice(0, 18), 128, 32);

  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const spriteMat = track(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(2.8, 0.7, 1);
  sprite.position.y = 3.25;
  return sprite;
};

// High-Detail Sculpted Male / Female Adventure Avatar (NO stick figures / NO cubes)
export const buildAdventureAvatar = ({ name, variant = 'host', gender = '', shadowTex, glowTex }, track) => {
  const root = new THREE.Group();
  const geo = (g) => track(g);
  const mat = (opts) => track(new THREE.MeshStandardMaterial(opts));

  const cleanGender = String(gender || '').trim().toLowerCase();
  const isFemale = cleanGender === 'female' ? true : (cleanGender === 'male' ? false : variant === 'partner');
  const isPartner = variant === 'partner';
  const isOther = variant === 'other';

  const accentHex = isFemale ? (isPartner ? 0xf43f5e : 0xec4899) : (isOther ? 0x8b5cf6 : 0x0284c7);
  const tunicHex = isFemale ? 0xfff1f2 : (isOther ? 0xede9fe : 0xf1f5f9);
  const headbandHex = isFemale ? 0xf43f5e : (isOther ? 0x7c3aed : 0x0ea5e9);

  const skinMat = mat({ color: isFemale ? 0xeab598 : 0xdfa282, roughness: 0.52, metalness: 0.04 });
  const hairMat = mat({ color: isFemale ? 0x3b180a : 0x2c1608, roughness: 0.72 });
  const tunicMat = mat({ color: tunicHex, roughness: 0.7 });
  const vestMat = mat({ color: accentHex, roughness: 0.48, metalness: 0.14 });
  const bandMat = mat({ color: headbandHex, roughness: 0.4, emissive: headbandHex, emissiveIntensity: 0.22 });
  const leatherMat = mat({ color: isFemale ? 0x7c2d12 : 0x5c2d12, roughness: 0.52, metalness: 0.1 });
  const brassMat = mat({ color: 0xfbbf24, roughness: 0.25, metalness: 0.88 });
  const pantsMat = mat({ color: isFemale ? 0x312e81 : 0x2f441f, roughness: 0.78 });
  const bootMat = mat({ color: isFemale ? 0x7f1d1d : 0x451a03, roughness: 0.58 });

  // Scale height cleanly so avatar ground sits right at root.y = 0
  const rig = new THREE.Group();
  rig.scale.setScalar(isFemale ? 0.89 : 0.94);
  root.add(rig);

  // 1. Contoured Lathe Torso (Male: athletic broad shoulder; Female: contoured hourglass + flared skirt)
  const torso = new THREE.Group();
  torso.position.y = 1.38;
  const torsoGeo = geo(new THREE.LatheGeometry(isFemale ? [
    new THREE.Vector2(0.0, -0.42),
    new THREE.Vector2(0.24, -0.40),
    new THREE.Vector2(0.20, -0.14),
    new THREE.Vector2(0.27, 0.08),
    new THREE.Vector2(0.29, 0.30),
    new THREE.Vector2(0.26, 0.46),
    new THREE.Vector2(0.14, 0.51),
    new THREE.Vector2(0.0, 0.51)
  ] : [
    new THREE.Vector2(0.0, -0.42),
    new THREE.Vector2(0.27, -0.40),
    new THREE.Vector2(0.26, -0.16),
    new THREE.Vector2(0.32, 0.06),
    new THREE.Vector2(0.38, 0.34),
    new THREE.Vector2(0.34, 0.48),
    new THREE.Vector2(0.16, 0.52),
    new THREE.Vector2(0.0, 0.52)
  ], 18));
  torsoGeo.scale(isFemale ? 0.94 : 1.06, 1.0, isFemale ? 0.72 : 0.78);
  torso.add(new THREE.Mesh(torsoGeo, tunicMat));

  // Stylized explorer vest jacket collar & belt
  const vest = new THREE.Mesh(geo(new THREE.CylinderGeometry(isFemale ? 0.28 : 0.35, isFemale ? 0.22 : 0.29, 0.46, 16, 1, true)), vestMat);
  vest.scale.set(isFemale ? 0.98 : 1.08, 1, isFemale ? 0.76 : 0.82);
  vest.position.y = 0.05;
  torso.add(vest);

  // Female flared pleated adventure skirt
  if (isFemale) {
    const skirt = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.24, 0.42, 0.38, 18)), vestMat);
    skirt.scale.set(1.0, 1.0, 0.84);
    skirt.position.y = -0.45;
    torso.add(skirt);
  }

  const belt = new THREE.Mesh(geo(new THREE.CylinderGeometry(isFemale ? 0.23 : 0.29, isFemale ? 0.24 : 0.3, 0.085, 16)), leatherMat);
  belt.scale.set(isFemale ? 0.98 : 1.06, 1, 0.78);
  belt.position.y = isFemale ? -0.26 : -0.35;
  torso.add(belt);

  const buckle = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8)), brassMat);
  buckle.rotation.x = Math.PI / 2;
  buckle.position.set(0, isFemale ? -0.26 : -0.35, 0.21);
  torso.add(buckle);

  // Back Explorer Satchel + Bedroll
  const pack = new THREE.Mesh(geo(new THREE.CapsuleGeometry(isFemale ? 0.125 : 0.15, isFemale ? 0.15 : 0.18, 6, 12)), leatherMat);
  pack.scale.set(isFemale ? 1.1 : 1.25, 1.0, 0.62);
  pack.position.set(0, 0.08, -0.24);
  torso.add(pack);

  const bedroll = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.06, 0.06, isFemale ? 0.34 : 0.42, 12)), vestMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.28, -0.24);
  torso.add(bedroll);

  rig.add(torso);

  // 2. Sculpted Head, Eyes, Male Bandana or Female Ponytail + Bow
  const head = new THREE.Group();
  head.position.y = 2.08;

  const neck = new THREE.Mesh(geo(new THREE.CylinderGeometry(isFemale ? 0.095 : 0.115, isFemale ? 0.12 : 0.14, 0.22, 12)), skinMat);
  neck.position.y = -0.15;
  head.add(neck);

  const skull = new THREE.Mesh(geo(new THREE.SphereGeometry(0.225, 18, 16)), skinMat);
  skull.scale.set(isFemale ? 0.92 : 0.98, 1.08, 1.0);
  head.add(skull);

  const eyeW = track(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
  const eyeP = track(new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  [-0.072, 0.072].forEach((ex) => {
    const s = new THREE.Mesh(geo(new THREE.SphereGeometry(0.027, 10, 8)), eyeW);
    s.scale.set(1.05, 0.9, 0.45);
    s.position.set(ex, 0.015, 0.206);
    head.add(s);
    const p = new THREE.Mesh(geo(new THREE.SphereGeometry(0.016, 8, 8)), eyeP);
    p.scale.set(1, 1, 0.55);
    p.position.set(ex, 0.015, 0.218);
    head.add(p);
  });

  if (isFemale) {
    const blushMat = track(new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.48 }));
    [-0.12, 0.12].forEach((bx) => {
      const blush = new THREE.Mesh(geo(new THREE.SphereGeometry(0.036, 8, 8)), blushMat);
      blush.scale.set(1.2, 0.7, 0.3);
      blush.position.set(bx, -0.045, 0.19);
      head.add(blush);
    });
  }

  const nose = new THREE.Mesh(geo(new THREE.SphereGeometry(0.022, 8, 8)), skinMat);
  nose.scale.set(0.9, 1.05, 0.9);
  nose.position.set(0, -0.025, 0.222);
  head.add(nose);

  const hair = new THREE.Mesh(geo(new THREE.SphereGeometry(0.242, 16, 14)), hairMat);
  hair.scale.set(isFemale ? 1.02 : 1.0, isFemale ? 0.96 : 0.88, 1.08);
  hair.position.set(0, 0.135, -0.04);
  head.add(hair);

  // Female Sculpted Flowing Ponytail + Hair Bow
  let ponytail = null;
  if (isFemale) {
    const backHair = new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.18, 0.18, 6, 12)), hairMat);
    backHair.scale.set(1.05, 1.0, 0.55);
    backHair.position.set(0, -0.02, -0.18);
    head.add(backHair);

    ponytail = new THREE.Group();
    ponytail.position.set(0, 0.12, -0.24);
    const pony = new THREE.Mesh(geo(new THREE.ConeGeometry(0.095, 0.48, 12)), hairMat);
    pony.position.set(0, -0.21, -0.05);
    pony.rotation.x = 0.22;
    ponytail.add(pony);

    const tie = new THREE.Mesh(geo(new THREE.TorusGeometry(0.055, 0.022, 8, 12)), bandMat);
    ponytail.add(tie);
    head.add(ponytail);
  }

  const headband = new THREE.Mesh(geo(new THREE.TorusGeometry(0.232, 0.03, 8, 20)), bandMat);
  headband.rotation.x = Math.PI / 2 - 0.1;
  headband.position.set(0, 0.105, -0.01);
  head.add(headband);

  const tailGeo = geo(new THREE.PlaneGeometry(0.075, 0.28, 1, 3));
  tailGeo.translate(0, -0.14, 0);
  const tailMat = track(new THREE.MeshStandardMaterial({ color: headbandHex, roughness: 0.55, side: THREE.DoubleSide }));
  const bandanaL = new THREE.Mesh(tailGeo, tailMat);
  bandanaL.position.set(-0.07, 0.07, -0.24);
  bandanaL.rotation.set(0.95, 0, -0.2);
  head.add(bandanaL);

  const bandanaR = new THREE.Mesh(tailGeo, tailMat);
  bandanaR.position.set(0.07, 0.06, -0.24);
  bandanaR.rotation.set(1.05, 0, 0.22);
  head.add(bandanaR);

  rig.add(head);

  // 3. Articulated Capsule Legs & Boots
  const makeLeg = (isLeft) => {
    const hip = new THREE.Group();
    hip.position.set(isLeft ? (isFemale ? -0.14 : -0.18) : (isFemale ? 0.14 : 0.18), 0.9, 0);

    const thigh = new THREE.Mesh(geo(new THREE.CapsuleGeometry(isFemale ? 0.105 : 0.125, 0.28, 6, 12)), pantsMat);
    thigh.position.y = -0.23;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.47;
    hip.add(knee);

    const boot = new THREE.Mesh(geo(new THREE.CapsuleGeometry(isFemale ? 0.09 : 0.105, 0.3, 6, 12)), bootMat);
    boot.position.y = -0.22;
    knee.add(boot);

    const shoe = new THREE.Mesh(geo(new THREE.CapsuleGeometry(isFemale ? 0.082 : 0.095, 0.17, 6, 10)), bootMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.02, 1, 0.72);
    shoe.position.set(0, -0.42, 0.07);
    knee.add(shoe);

    rig.add(hip);
    return { hip, knee };
  };

  // 4. Articulated Capsule Arms
  const makeArm = (isLeft) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(isLeft ? (isFemale ? -0.31 : -0.39) : (isFemale ? 0.31 : 0.39), 1.72, 0);

    const upper = new THREE.Mesh(geo(new THREE.CapsuleGeometry(isFemale ? 0.078 : 0.096, 0.27, 6, 12)), skinMat);
    upper.position.y = -0.22;
    shoulder.add(upper);

    const lower = new THREE.Mesh(geo(new THREE.CapsuleGeometry(isFemale ? 0.068 : 0.084, 0.25, 6, 10)), skinMat);
    lower.position.set(0, -0.51, 0.06);
    lower.rotation.x = -0.35;
    shoulder.add(lower);

    const glove = new THREE.Mesh(geo(new THREE.SphereGeometry(isFemale ? 0.064 : 0.076, 10, 10)), leatherMat);
    glove.position.set(0, -0.66, 0.13);
    shoulder.add(glove);

    rig.add(shoulder);
    return shoulder;
  };

  const leftLeg = makeLeg(true);
  const rightLeg = makeLeg(false);
  const leftArm = makeArm(true);
  const rightArm = makeArm(false);

  // 5. Floating Sculpted Heart Crest + Glow + Nametag + Soft Ground Contact Shadow
  const heartGeo = geo(createHeartGemGeometry());
  const heartMat = mat({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.9,
    metalness: 0.5,
    roughness: 0.2
  });
  const floatingHeart = new THREE.Mesh(heartGeo, heartMat);
  floatingHeart.scale.setScalar(0.32);
  floatingHeart.position.y = 2.65;
  root.add(floatingHeart);

  const nametag = createNametagSprite(name, variant, track);
  root.add(nametag);

  const shadowMat = track(new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false
  }));
  const shadowGeo = geo(new THREE.PlaneGeometry(1.65, 1.65));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.05;
  root.add(shadow);

  return {
    group: root,
    rig,
    gender: isFemale ? 'female' : 'male',
    torso,
    head,
    bandanaL,
    bandanaR,
    ponytail,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    floatingHeart,
    nametag,
    shadow,
    auraGlowTex: glowTex
  };
};

// Build Full Multi-Zone Tropical Adventure Island (NO Museum, NO Photos!)
export const buildIslandAdventureWorld = (scene, assets, getHeightAt, track) => {
  const geo = (g) => track(g);
  const mat = (m) => track(m && m.isMaterial ? m : new THREE.MeshStandardMaterial(m));

  const masonryMat = mat(new THREE.MeshStandardMaterial({
    map: assets.masonryTex.map,
    bumpMap: assets.masonryTex.bumpMap,
    bumpScale: 0.06,
    roughness: 0.85,
    metalness: 0.08
  }));

  const cliffMat = mat(new THREE.MeshStandardMaterial({
    map: assets.cliffTex.map,
    bumpMap: assets.cliffTex.bumpMap,
    bumpScale: 0.09,
    roughness: 0.9,
    metalness: 0.04
  }));

  const barkMat = mat(new THREE.MeshStandardMaterial({
    map: assets.barkTex.map,
    bumpMap: assets.barkTex.bumpMap,
    bumpScale: 0.06,
    roughness: 0.9
  }));

  const palmLeafMat = mat(new THREE.MeshStandardMaterial({
    color: 0x15803d,
    roughness: 0.55,
    metalness: 0.05,
    side: THREE.DoubleSide
  }));

  const timberMat = mat(new THREE.MeshStandardMaterial({
    map: assets.barkTex.map,
    color: 0x92400e,
    roughness: 0.82
  }));

  const bronzeMat = mat(new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.45, metalness: 0.85 }));
  const flameOuterMat = mat(new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 }));
  const flameInnerMat = mat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  const torchGlowMat = mat(new THREE.MeshBasicMaterial({
    map: assets.fireGlowTex,
    color: 0xfb923c,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));

  const ropeMat = mat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
  const roofMat = mat(new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.65, metalness: 0.1 }));

  const animatedFlames = [];
  const palmCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.45, 2.5, 0.15),
    new THREE.Vector3(1.15, 5.1, 0.3)
  );
  const palmTrunkGeo = geo(new THREE.TubeGeometry(palmCurve, 10, 0.22, 8, false));
  const curvedLeafGeo = geo(createCurvedPalmLeafGeometry(3.2, 0.86));

  const addFlameTeardrop = (parent, x, y, z, scale = 1.0) => {
    const fg = new THREE.Group();
    fg.position.set(x, y, z);
    fg.scale.setScalar(scale);

    const makeDrop = (r, h) => geo(new THREE.LatheGeometry([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(r * 0.85, h * 0.15),
      new THREE.Vector2(r, h * 0.35),
      new THREE.Vector2(r * 0.6, h * 0.68),
      new THREE.Vector2(0, h)
    ], 12));

    const outerF = new THREE.Mesh(makeDrop(0.22, 0.75), flameOuterMat);
    const innerF = new THREE.Mesh(makeDrop(0.12, 0.48), flameInnerMat);
    const halo = new THREE.Mesh(geo(new THREE.PlaneGeometry(2.1, 2.1)), torchGlowMat);
    halo.position.y = 0.28;
    fg.add(outerF, innerF, halo);
    parent.add(fg);
    animatedFlames.push({ outerF, innerF, halo, phase: Math.random() * 10 });
  };

  // 1. Sunrise Beach Wooden Pier extending into lagoon at (0, 29..39)
  const pierGroup = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const pz = 28.5 + i * 1.35;
    const plank = new THREE.Mesh(geo(new THREE.BoxGeometry(3.6, 0.16, 1.1)), timberMat);
    plank.position.set(0, 0.95, pz);
    plank.castShadow = true;
    plank.receiveShadow = true;
    pierGroup.add(plank);
  }
  [-1.65, 1.65].forEach((px) => {
    [29.5, 34.0, 38.2].forEach((pz) => {
      const post = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.14, 0.16, 2.5, 8)), barkMat);
      post.position.set(px, 0.45, pz);
      pierGroup.add(post);
      if (pz === 38.2) {
        const bowl = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.22, 0.12, 0.22, 10)), bronzeMat);
        bowl.position.set(px, 1.75, pz);
        pierGroup.add(bowl);
        addFlameTeardrop(pierGroup, px, 1.85, pz, 0.75);
      }
    });
  });
  scene.add(pierGroup);

  // 2. Ancient Sun Sanctuary Temple & Co-op Dual Harmony Pads at (0, -21)
  const templeY = getHeightAt(0, -21);
  const templeGroup = new THREE.Group();
  templeGroup.position.set(0, templeY, -21);

  const dais = new THREE.Mesh(geo(new THREE.CylinderGeometry(6.4, 7.2, 0.6, 12)), masonryMat);
  dais.position.y = 0.2;
  dais.receiveShadow = true;
  templeGroup.add(dais);

  const innerDais = new THREE.Mesh(geo(new THREE.CylinderGeometry(4.4, 4.9, 0.45, 12)), masonryMat);
  innerDais.position.y = 0.65;
  innerDais.receiveShadow = true;
  templeGroup.add(innerDais);

  const colGeo = geo(new THREE.CylinderGeometry(0.36, 0.44, 4.2, 8));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const cx = Math.cos(a) * 5.2;
    const cz = Math.sin(a) * 5.2;
    const col = new THREE.Mesh(colGeo, masonryMat);
    col.position.set(cx, 2.55, cz);
    col.castShadow = true;
    templeGroup.add(col);
    const brazier = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.28, 0.15, 0.24, 10)), bronzeMat);
    brazier.position.set(cx, 4.75, cz);
    templeGroup.add(brazier);
    addFlameTeardrop(templeGroup, cx, 4.88, cz, 0.85);
  }

  // Sun Monument Altar & Beacon Beam (activates when Dual Harmony Pads trigger!)
  const altar = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.9, 1.2, 1.2, 8)), masonryMat);
  altar.position.y = 1.3;
  templeGroup.add(altar);

  const beaconCrystal = new THREE.Mesh(
    geo(new THREE.OctahedronGeometry(0.75, 0)),
    mat({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.1, metalness: 0.7, roughness: 0.15 })
  );
  beaconCrystal.position.y = 2.65;
  templeGroup.add(beaconCrystal);

  const beaconBeam = new THREE.Mesh(
    geo(new THREE.CylinderGeometry(0.35, 1.2, 32, 14, 1, true)),
    mat({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  beaconBeam.position.y = 18;
  templeGroup.add(beaconBeam);
  scene.add(templeGroup);

  // Dual Co-op Pressure Pads right in front of the Sun Sanctuary (placed cleanly on terrain)
  const pad1Y = getHeightAt(-2.8, -14.5);
  const pad2Y = getHeightAt(2.8, -14.5);
  const pad1 = new THREE.Mesh(
    geo(new THREE.CylinderGeometry(1.45, 1.6, 0.26, 18)),
    mat({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8, roughness: 0.25, metalness: 0.5 })
  );
  pad1.position.set(-2.8, pad1Y + 0.1, -14.5);
  scene.add(pad1);

  const pad2 = new THREE.Mesh(
    geo(new THREE.CylinderGeometry(1.45, 1.6, 0.26, 18)),
    mat({ color: 0xf43f5e, emissive: 0xbe185d, emissiveIntensity: 0.8, roughness: 0.25, metalness: 0.5 })
  );
  pad2.position.set(2.8, pad2Y + 0.1, -14.5);
  scene.add(pad2);

  // 3. Lovers' Cliffside Gazebo & Crackling Campfire at (-16, -9)
  const campY = getHeightAt(-16, -9);
  const gazeboGroup = new THREE.Group();
  gazeboGroup.position.set(-16, campY, -9);

  const gBase = new THREE.Mesh(geo(new THREE.CylinderGeometry(4.2, 4.7, 0.5, 8)), masonryMat);
  gBase.position.y = 0.22;
  gBase.receiveShadow = true;
  gazeboGroup.add(gBase);

  const gStep = new THREE.Mesh(geo(new THREE.CylinderGeometry(3.75, 4.0, 0.26, 8)), timberMat);
  gStep.position.y = 0.52;
  gStep.receiveShadow = true;
  gazeboGroup.add(gStep);

  const roof = new THREE.Mesh(geo(new THREE.ConeGeometry(4.65, 2.35, 8)), roofMat);
  roof.position.y = 4.65;
  roof.castShadow = true;
  gazeboGroup.add(roof);

  const roofTrim = new THREE.Mesh(geo(new THREE.CylinderGeometry(4.55, 4.72, 0.22, 8)), bronzeMat);
  roofTrim.position.y = 3.52;
  gazeboGroup.add(roofTrim);

  const roofFinial = new THREE.Mesh(geo(new THREE.OctahedronGeometry(0.32, 0)), bronzeMat);
  roofFinial.position.y = 5.95;
  gazeboGroup.add(roofFinial);

  const lanternOrb = new THREE.Mesh(
    geo(new THREE.SphereGeometry(0.28, 12, 10)),
    mat({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.6 })
  );
  lanternOrb.position.y = 3.05;
  gazeboGroup.add(lanternOrb);
  const lanternHalo = new THREE.Mesh(geo(new THREE.PlaneGeometry(2.6, 2.6)), torchGlowMat);
  lanternHalo.position.y = 3.05;
  gazeboGroup.add(lanternHalo);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const post = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.14, 0.19, 3.3, 8)), timberMat);
    post.position.set(Math.cos(a) * 3.45, 2.0, Math.sin(a) * 3.45);
    post.castShadow = true;
    gazeboGroup.add(post);
  }
  scene.add(gazeboGroup);

  // Crackling Campfire Circle near Gazebo (-11.5, -5.5)
  const fireX = -11.5;
  const fireZ = -5.5;
  const fireY = getHeightAt(fireX, fireZ);
  const fireGroup = new THREE.Group();
  fireGroup.position.set(fireX, fireY, fireZ);
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * Math.PI * 2;
    const rock = new THREE.Mesh(geo(new THREE.DodecahedronGeometry(0.28, 0)), cliffMat);
    rock.position.set(Math.cos(a) * 0.9, 0.15, Math.sin(a) * 0.9);
    fireGroup.add(rock);
  }
  for (let l = 0; l < 3; l++) {
    const log = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.12, 0.14, 1.4, 8)), barkMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (l / 3) * Math.PI;
    log.position.y = 0.18;
    fireGroup.add(log);
  }
  addFlameTeardrop(fireGroup, 0, 0.28, 0, 1.35);
  scene.add(fireGroup);

  // 4. Emerald Waterfall Cliff & Lagoon Curtain at (17, -17)
  const wfCliffGeo = geo(new THREE.IcosahedronGeometry(3.6, 2));
  const wPos = wfCliffGeo.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const vx = wPos.getX(i);
    const vy = wPos.getY(i);
    const vz = wPos.getZ(i);
    const n = 1 + Math.sin(vx * 0.9 + vz * 1.1) * 0.16;
    wPos.setXYZ(i, vx * n, vy * (vy > 0 ? 1.28 : 0.88), vz * n);
  }
  wfCliffGeo.computeVertexNormals();

  [
    { x: 20.4, y: 6.4, z: -20.6, sx: 1.5, sy: 2.0, sz: 1.3 },
    { x: 23.0, y: 4.5, z: -14.8, sx: 1.25, sy: 1.55, sz: 1.2 },
    { x: 14.8, y: 4.8, z: -22.2, sx: 1.25, sy: 1.65, sz: 1.2 },
    { x: -26.0, y: 2.5, z: -20.0, sx: 1.6, sy: 1.8, sz: 1.5 },
    { x: -25.0, y: 2.2, z: 10.0, sx: 1.4, sy: 1.5, sz: 1.5 }
  ].forEach((c) => {
    const m = new THREE.Mesh(wfCliffGeo, cliffMat);
    m.position.set(c.x, c.y, c.z);
    m.scale.set(c.sx, c.sy, c.sz);
    m.receiveShadow = true;
    scene.add(m);
  });

  // Animated Waterfall Curtain flowing clearly down the open canyon face into lagoon pool
  const waterfallMat = mat(new THREE.MeshBasicMaterial({
    map: assets.waterfallTex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false
  }));
  const waterfallMesh = new THREE.Mesh(geo(new THREE.PlaneGeometry(4.6, 9.8, 4, 6)), waterfallMat);
  waterfallMesh.rotation.order = 'YXZ';
  waterfallMesh.position.set(13.9, 5.2, -13.9);
  waterfallMesh.rotation.y = -Math.PI * 0.25;
  waterfallMesh.rotation.x = -0.24;
  scene.add(waterfallMesh);

  // Frothy mist ring at waterfall splashdown
  const splashMist = new THREE.Mesh(
    geo(new THREE.CircleGeometry(3.6, 20)),
    mat({
      map: assets.fireGlowTex,
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  splashMist.rotation.x = -Math.PI / 2;
  splashMist.position.set(12.2, 1.74, -12.2);
  scene.add(splashMist);

  // Waterfall Lagoon Pool Water Disk at (11.6, 1.62, -11.6)
  const poolDisk = new THREE.Mesh(
    geo(new THREE.CircleGeometry(6.3, 28)),
    mat({
      color: 0x06b6d4,
      normalMap: assets.waterNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.14,
      metalness: 0.84,
      transparent: true,
      opacity: 0.88
    })
  );
  poolDisk.rotation.x = -Math.PI / 2;
  poolDisk.position.set(11.6, 1.62, -11.6);
  scene.add(poolDisk);

  // Elevated Suspended Wooden Rope Bridge over Creek Canyon (4.8,-6.2) -> (11.8,-8.8)
  const bridgeGroup = new THREE.Group();
  const bridgeLen = 9;
  for (let b = 0; b < bridgeLen; b++) {
    const t = b / (bridgeLen - 1);
    const bx = 4.8 + t * 7.0;
    const bz = -6.2 - t * 2.6;
    const archY = Math.max(getHeightAt(bx, bz) + 0.65, 2.75) + Math.sin(t * Math.PI) * 0.65;
    const plank = new THREE.Mesh(geo(new THREE.BoxGeometry(0.76, 0.14, 2.3)), timberMat);
    plank.position.set(bx, archY, bz);
    plank.rotation.y = 0.355;
    plank.castShadow = true;
    bridgeGroup.add(plank);
  }
  [0, 1].forEach((endIdx) => {
    const ex = endIdx === 0 ? 4.8 : 11.8;
    const ez = endIdx === 0 ? -6.2 : -8.8;
    const ey = Math.max(getHeightAt(ex, ez), 2.1);
    [-1.15, 1.15].forEach((side) => {
      const px = ex - Math.sin(0.355) * side;
      const pz = ez + Math.cos(0.355) * side;
      const post = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.11, 0.13, 2.0, 8)), barkMat);
      post.position.set(px, ey + 0.85, pz);
      post.castShadow = true;
      bridgeGroup.add(post);
    });
  });
  [-1.1, 1.1].forEach((side) => {
    const ropeSpan = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.045, 0.045, 7.6, 6)), ropeMat);
    ropeSpan.rotation.z = Math.PI / 2;
    ropeSpan.rotation.y = 0.355;
    ropeSpan.position.set(8.3 - Math.sin(0.355) * side, 3.6, -7.5 + Math.cos(0.355) * side);
    bridgeGroup.add(ropeSpan);
  });
  scene.add(bridgeGroup);

  // Tropical Emerald Shrub Clusters along Sanctuary, Gazebo & Coastal Paths
  const bushGeo = geo(new THREE.DodecahedronGeometry(0.65, 1));
  const bushMat = mat({ color: 0x15803d, roughness: 0.88, metalness: 0.02 });
  [
    [-12.5, -12.5], [-19.5, -5.5], [-6.8, -19.5], [6.8, -19.5],
    [3.8, -7.8], [13.2, -5.8], [-4.2, 16.5], [4.2, 16.5],
    [-14.0, 9.0], [14.0, 8.5]
  ].forEach(([bx, bz], i) => {
    const by = getHeightAt(bx, bz);
    for (let k = 0; k < 2; k++) {
      const bm = new THREE.Mesh(bushGeo, bushMat);
      bm.position.set(bx + (k === 0 ? 0 : 0.65), by + 0.32, bz + (k === 0 ? 0 : -0.45));
      bm.scale.setScalar((0.85 + ((i + k) % 3) * 0.25) * (k === 0 ? 1 : 0.72));
      bm.castShadow = true;
      scene.add(bm);
    }
  });

  // 5. Ancient Wind Geyser Jump Pads (Launch Explorers Skyward!)
  const geyserSpots = [
    { x: -6.5, z: 4.5 },
    { x: 8.5, z: -2.0 }
  ];
  const geyserMeshes = geyserSpots.map((sp) => {
    const gy = getHeightAt(sp.x, sp.z);
    const ring = new THREE.Mesh(
      geo(new THREE.TorusGeometry(1.15, 0.16, 10, 22)),
      mat({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.0, roughness: 0.2 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sp.x, gy + 0.16, sp.z);
    scene.add(ring);
    return { x: sp.x, y: gy, z: sp.z, ring };
  });

  // 6. 14 Curved Tropical Palm Trees Placed Directly on Terrain Surface
  const palmSpots = [
    [-22, 16], [-18, 22], [-8, 24], [8, 25], [20, 19],
    [25, 8], [24, -4], [6, -27], [-7, -27], [-24, -18],
    [-28, -2], [-9, -15], [5, -10], [18, 12]
  ];
  palmSpots.forEach(([px, pz], idx) => {
    const py = getHeightAt(px, pz);
    const tree = new THREE.Group();
    tree.position.set(px, py - 0.15, pz);
    tree.rotation.y = idx * 1.37;
    tree.scale.setScalar(0.88 + (idx % 3) * 0.14);

    const trunk = new THREE.Mesh(palmTrunkGeo, barkMat);
    trunk.castShadow = true;
    tree.add(trunk);

    const crown = new THREE.Group();
    crown.position.set(1.15, 5.05, 0.3);
    for (let f = 0; f < 8; f++) {
      const hub = new THREE.Group();
      hub.rotation.y = (f / 8) * Math.PI * 2 + (f % 2) * 0.15;
      const frond = new THREE.Mesh(curvedLeafGeo, palmLeafMat);
      frond.rotation.x = 1.3 + (f % 3) * 0.16;
      hub.add(frond);
      crown.add(hub);
    }
    tree.add(crown);
    scene.add(tree);
  });

  // 7. 7 Glowing Sculpted Heart-Gem Relics Hidden Across Landmarks (0 photos, pure adventure!)
  const crystalCoords = [
    [0, 35.5],      // Sunrise Beach Pier tip
    [11.5, -11.5],  // Emerald Waterfall Lagoon
    [-16, -9],      // Lovers' Cliffside Gazebo
    [9.2, -7.2],    // Rope Bridge arch
    [0, -21],       // Sun Sanctuary Altar
    [-21, 12],      // West Palm Cove
    [17, 15]        // East Coastal Ruins
  ];
  const crystalGeo = geo(createHeartGemGeometry());
  const crystalMat = mat({
    color: 0xf43f5e,
    emissive: 0xbe123c,
    emissiveIntensity: 0.9,
    metalness: 0.65,
    roughness: 0.15
  });
  const crystalMeshes = crystalCoords.map(([cx, cz], idx) => {
    const cy = Math.max(getHeightAt(cx, cz), 1.0) + 1.15;
    const mesh = new THREE.Mesh(crystalGeo, crystalMat);
    mesh.position.set(cx, cy, cz);
    mesh.scale.setScalar(0.85);
    mesh.userData = { id: idx, baseY: cy, collected: false };
    scene.add(mesh);
    return mesh;
  });

  // 8. Glowing Hand-Holding Love Clasp & Ribbon (connects clasped hands cleanly)
  const ribbonMat = mat({
    color: 0xfb7185,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.45,
    transparent: true,
    opacity: 0.88
  });
  const holdRibbon = new THREE.Group();
  const claspOrb = new THREE.Mesh(geo(new THREE.SphereGeometry(0.11, 10, 10)), ribbonMat);
  const claspRing = new THREE.Mesh(geo(new THREE.TorusGeometry(0.16, 0.035, 8, 18)), mat({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.1 }));
  claspRing.rotation.x = Math.PI / 2;
  holdRibbon.add(claspOrb, claspRing);
  holdRibbon.visible = false;
  scene.add(holdRibbon);

  // 9. Cliffside Rope Climb Adventure Tower & Summit Bell at (-18.5, 4.5)
  const tx = -18.5;
  const tz = 4.5;
  const tBaseY = getHeightAt(tx, tz);
  const tDeckY = tBaseY + 7.35;
  const towerGroup = new THREE.Group();
  towerGroup.position.set(tx, tBaseY, tz);

  [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]].forEach(([px, pz]) => {
    const leg = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.18, 0.24, 7.6, 8)), barkMat);
    leg.position.set(px, 3.75, pz);
    leg.castShadow = true;
    towerGroup.add(leg);
  });

  const deck = new THREE.Mesh(geo(new THREE.BoxGeometry(4.4, 0.3, 4.4)), timberMat);
  deck.position.y = 7.2;
  deck.castShadow = true;
  deck.receiveShadow = true;
  towerGroup.add(deck);

  // Safety guard rails + A-Frame Summit Bell Arch
  [-1.95, 1.95].forEach((rPos) => {
    const barZ = new THREE.Mesh(geo(new THREE.BoxGeometry(4.2, 0.12, 0.12)), timberMat);
    barZ.position.set(0, 8.15, rPos);
    towerGroup.add(barZ);
  });
  const barBack = new THREE.Mesh(geo(new THREE.BoxGeometry(0.12, 0.12, 4.2)), timberMat);
  barBack.position.set(-1.95, 8.15, 0);
  towerGroup.add(barBack);

  const archPostL = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 8)), barkMat);
  archPostL.position.set(-0.9, 8.4, 0);
  const archPostR = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 8)), barkMat);
  archPostR.position.set(0.9, 8.4, 0);
  const archTop = new THREE.Mesh(geo(new THREE.BoxGeometry(2.2, 0.14, 0.18)), timberMat);
  archTop.position.set(0, 9.55, 0);
  towerGroup.add(archPostL, archPostR, archTop);

  const summitBell = new THREE.Mesh(
    geo(new THREE.ConeGeometry(0.38, 0.55, 14)),
    mat({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.45, metalness: 0.9, roughness: 0.18 })
  );
  summitBell.position.set(0, 9.1, 0);
  towerGroup.add(summitBell);

  // Hanging Thick Braided Climbing Rope anchored on front (+X) edge toward Plaza
  const ropeAnchorX = tx + 2.25;
  const ropeAnchorZ = tz;
  const climbRope = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.085, 0.085, 7.6, 10)), ropeMat);
  climbRope.position.set(2.25, 3.65, 0);
  towerGroup.add(climbRope);
  for (let k = 0; k < 6; k++) {
    const knot = new THREE.Mesh(geo(new THREE.SphereGeometry(0.15, 8, 8)), ropeMat);
    knot.position.set(2.25, 0.9 + k * 1.15, 0);
    towerGroup.add(knot);
  }
  const ropeRingMat = mat({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.0, roughness: 0.25 });
  const climbPadRing = new THREE.Mesh(geo(new THREE.TorusGeometry(1.15, 0.1, 8, 22)), ropeRingMat);
  climbPadRing.rotation.x = Math.PI / 2;
  const ropeGroundRelY = getHeightAt(ropeAnchorX, ropeAnchorZ) - tBaseY;
  climbPadRing.position.set(2.25, ropeGroundRelY + 0.12, 0);
  towerGroup.add(climbPadRing);
  scene.add(towerGroup);

  // 10. Couple Tandem Romantic Lagoon Boat Docked in Deep Water beside Sunrise Pier End (3.6, 0.34, 38.6)
  const boatGroup = new THREE.Group();
  const boatStart = { x: 3.6, y: 0.34, z: 38.6 };
  boatGroup.position.set(boatStart.x, boatStart.y, boatStart.z);

  const hullGeo = geo(new THREE.CapsuleGeometry(0.92, 2.75, 8, 16));
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.scale(1.18, 0.56, 1.0);
  const hullMat = mat({ color: 0x92400e, map: assets.barkTex.map, roughness: 0.58 });
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = -0.04;
  hull.castShadow = true;
  boatGroup.add(hull);

  const boatDeckMat = mat({ color: 0xd97706, roughness: 0.6 });
  const boatFloor = new THREE.Mesh(geo(new THREE.BoxGeometry(1.55, 0.14, 2.85)), boatDeckMat);
  boatFloor.position.set(0, 0.24, 0);
  boatGroup.add(boatFloor);

  const gunwaleMat = mat({ color: 0xfef3c7, roughness: 0.45 });
  [-0.86, 0.86].forEach((rx) => {
    const sideRail = new THREE.Mesh(geo(new THREE.BoxGeometry(0.14, 0.24, 2.9)), gunwaleMat);
    sideRail.position.set(rx, 0.38, 0);
    sideRail.castShadow = true;
    boatGroup.add(sideRail);
  });
  const prowTrim = new THREE.Mesh(geo(new THREE.ConeGeometry(0.9, 1.15, 6)), gunwaleMat);
  prowTrim.rotation.x = -Math.PI / 2;
  prowTrim.scale.set(1.0, 1.0, 0.32);
  prowTrim.position.set(0, 0.36, -1.65);
  const sternTrim = new THREE.Mesh(geo(new THREE.BoxGeometry(1.75, 0.26, 0.18)), gunwaleMat);
  sternTrim.position.set(0, 0.38, 1.48);
  boatGroup.add(prowTrim, sternTrim);

  const innerTrimMat = mat({ color: 0xfef3c7, roughness: 0.6 });
  const seatFront = new THREE.Mesh(geo(new THREE.BoxGeometry(1.38, 0.16, 0.52)), mat({ color: 0xf43f5e, roughness: 0.45 }));
  seatFront.position.set(0, 0.34, -0.58);
  const seatBack = new THREE.Mesh(geo(new THREE.BoxGeometry(1.38, 0.16, 0.52)), mat({ color: 0x0ea5e9, roughness: 0.45 }));
  seatBack.position.set(0, 0.34, 0.58);
  boatGroup.add(seatFront, seatBack);

  const lanternStem = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.055, 0.055, 0.9, 8)), bronzeMat);
  lanternStem.position.set(0, 0.72, -1.85);
  const boatLantern = new THREE.Mesh(
    geo(new THREE.SphereGeometry(0.18, 10, 10)),
    mat({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.8 })
  );
  boatLantern.position.set(0, 1.2, -1.85);
  const boatGlow = new THREE.Mesh(geo(new THREE.PlaneGeometry(1.5, 1.5)), innerTrimMat);
  boatGlow.material = torchGlowMat;
  boatGlow.position.set(0, 1.2, -1.85);
  boatGroup.add(lanternStem, boatLantern, boatGlow);
  scene.add(boatGroup);

  return {
    animatedFlames,
    waterfallMesh,
    pad1,
    pad2,
    beaconCrystal,
    beaconBeam,
    geyserMeshes,
    crystalMeshes,
    holdRibbon,
    climbTower: {
      x: tx,
      z: tz,
      baseY: tBaseY,
      topY: tDeckY,
      ropeX: ropeAnchorX,
      ropeZ: ropeAnchorZ,
      summitBell
    },
    boat: {
      group: boatGroup,
      startX: boatStart.x,
      startY: boatStart.y,
      startZ: boatStart.z
    }
  };
};
