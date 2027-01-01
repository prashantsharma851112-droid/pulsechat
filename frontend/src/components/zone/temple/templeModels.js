import * as THREE from 'three';

// Rounded curved palm frond blade (organic botanical curve, NOT a cone)
const createCurvedLeafGeometry = (length = 2.9, width = 0.78) => {
  const segL = 7;
  const segW = 2;
  const geo = new THREE.PlaneGeometry(width, length, segW, segL);
  geo.translate(0, length * 0.5, 0);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / length));
    // Taper tip & base gracefully
    const widthScale = Math.sin(Math.pow(t, 0.7) * Math.PI);
    const newX = x * (0.25 + 0.85 * widthScale);
    // Natural gravity arch droop along length + subtle V-crease across rib
    const droopZ = Math.pow(t, 1.85) * 1.35;
    const creaseZ = -Math.abs(x) * 0.16;
    pos.setXYZ(i, newX, y * 0.92 - t * t * 0.35, droopZ + creaseZ);
  }
  geo.computeVertexNormals();
  return geo;
};

// Beveled Extruded Aztec Gold Sun Medallion (Zero BoxGeometry!)
const createAztecCoinGeometry = () => {
  const shape = new THREE.Shape();
  const sides = 10;
  const r = 0.28;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const rad = i % 2 === 0 ? r : r * 0.9;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  // Inner sacred center diamond cutout
  const hole = new THREE.Path();
  const hr = 0.085;
  hole.moveTo(0, hr);
  hole.lineTo(hr, 0);
  hole.lineTo(0, -hr);
  hole.lineTo(-hr, 0);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 12
  });
  geo.center();
  return geo;
};

// True Rounded Stone Archway Extrusion for Temple Portals
const createStoneArchGeometry = (outerR = 4.35, innerR = 3.45, depth = 1.35) => {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI, false);
  shape.lineTo(-innerR, 0);
  shape.absarc(0, 0, innerR, Math.PI, 0, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
    curveSegments: 20
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
};

// Smooth Beveled Direction Chevron for 90-degree Corner Turns
const createChevronGeometry = (dir = 'right') => {
  const s = dir === 'right' ? 1 : -1;
  const shape = new THREE.Shape();
  shape.moveTo(-0.55 * s, 0.9);
  shape.lineTo(0.05 * s, 0.9);
  shape.lineTo(0.85 * s, 0);
  shape.lineTo(0.05 * s, -0.9);
  shape.lineTo(-0.55 * s, -0.9);
  shape.lineTo(0.22 * s, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2
  });
  geo.center();
  return geo;
};

// Sculpted High-Poly Explorer Hero (Organic Lathe & Capsule Anatomy + Satchel + Bandana)
export const buildExplorerHero = (shadowTex, glowTex, track) => {
  const root = new THREE.Group();
  // Face forward down the -Z runway while preserving world-space bank/slide Euler axes on root
  const modelPivot = new THREE.Group();
  modelPivot.rotation.y = Math.PI;
  root.add(modelPivot);

  const mat = (opts) => track(new THREE.MeshStandardMaterial(opts));
  const geo = (g) => track(g);

  const skinMat = mat({ color: 0xdda180, roughness: 0.52, metalness: 0.04 });
  const hairMat = mat({ color: 0x9a3412, roughness: 0.78 });
  const shirtMat = mat({ color: 0xf5f2eb, roughness: 0.72 });
  const shirtTrimMat = mat({ color: 0xd6d0c4, roughness: 0.8 });
  const bandanaMat = mat({ color: 0xdc2626, roughness: 0.55, emissive: 0x450a0a, emissiveIntensity: 0.15 });
  const leatherMat = mat({ color: 0x5c2d12, roughness: 0.48, metalness: 0.12 });
  const darkLeatherMat = mat({ color: 0x3b1b0a, roughness: 0.55, metalness: 0.1 });
  const brassMat = mat({ color: 0xf59e0b, roughness: 0.25, metalness: 0.88 });
  const trousersMat = mat({ color: 0x2f441f, roughness: 0.76 });
  const cargoMat = mat({ color: 0x233416, roughness: 0.82 });
  const soleMat = mat({ color: 0x18181b, roughness: 0.9 });

  const setShadow = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // 1. Contoured Athletic Torso via LatheGeometry
  const torso = new THREE.Group();
  torso.position.y = 1.36;

  const torsoProfile = [
    new THREE.Vector2(0.0, -0.44),
    new THREE.Vector2(0.28, -0.42),
    new THREE.Vector2(0.27, -0.18),
    new THREE.Vector2(0.32, 0.05),
    new THREE.Vector2(0.39, 0.34),
    new THREE.Vector2(0.35, 0.49),
    new THREE.Vector2(0.18, 0.53),
    new THREE.Vector2(0.0, 0.54)
  ];
  const chestGeo = geo(new THREE.LatheGeometry(torsoProfile, 24));
  chestGeo.scale(1.06, 1.0, 0.76);
  torso.add(setShadow(new THREE.Mesh(chestGeo, shirtMat)));

  // Collar & diagonal leather satchel strap
  const collar = setShadow(new THREE.Mesh(geo(new THREE.TorusGeometry(0.17, 0.045, 10, 20)), shirtTrimMat));
  collar.rotation.x = Math.PI / 2 + 0.15;
  collar.position.set(0, 0.49, 0.01);
  torso.add(collar);

  const strap = setShadow(new THREE.Mesh(geo(new THREE.TorusGeometry(0.34, 0.032, 8, 22)), leatherMat));
  strap.scale.set(1.05, 1.35, 0.82);
  strap.rotation.z = 0.55;
  strap.position.set(0, 0.08, 0);
  torso.add(strap);

  // Sculpted Leather Explorer Satchel & Bedroll on Back (hero view from camera!)
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 0.08, -0.28);

  const packBody = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.16, 0.2, 8, 14)), leatherMat));
  packBody.scale.set(1.28, 1.0, 0.65);
  packGroup.add(packBody);

  const packFlap = setShadow(new THREE.Mesh(geo(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 14)), darkLeatherMat));
  packFlap.scale.set(1.1, 1.0, 0.7);
  packFlap.position.set(0, 0.12, -0.02);
  packGroup.add(packFlap);

  const packClasp = setShadow(new THREE.Mesh(geo(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 10)), brassMat));
  packClasp.rotation.x = Math.PI / 2;
  packClasp.position.set(0, 0.05, -0.12);
  packGroup.add(packClasp);

  const bedroll = setShadow(new THREE.Mesh(geo(new THREE.CylinderGeometry(0.075, 0.075, 0.46, 14)), trousersMat));
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.25, -0.02);
  packGroup.add(bedroll);

  torso.add(packGroup);

  // Leather Waist Belt & Rounded Brass Buckle
  const belt = setShadow(new THREE.Mesh(geo(new THREE.CylinderGeometry(0.3, 0.305, 0.095, 22)), darkLeatherMat));
  belt.scale.set(1.06, 1, 0.78);
  belt.position.y = -0.37;
  torso.add(belt);

  const buckle = setShadow(new THREE.Mesh(geo(new THREE.CylinderGeometry(0.055, 0.055, 0.045, 8)), brassMat));
  buckle.rotation.x = Math.PI / 2;
  buckle.position.set(0, -0.37, 0.24);
  torso.add(buckle);

  modelPivot.add(torso);

  // 2. Sculpted Head, Hair, Bandana & Fluttering Ribbon Tails
  const headGroup = new THREE.Group();
  headGroup.position.y = 2.08;

  const neck = setShadow(new THREE.Mesh(geo(new THREE.CylinderGeometry(0.115, 0.145, 0.24, 16)), skinMat));
  neck.position.y = -0.15;
  headGroup.add(neck);

  const skullGeo = geo(new THREE.SphereGeometry(0.24, 22, 20));
  skullGeo.scale(0.96, 1.12, 1.04);
  headGroup.add(setShadow(new THREE.Mesh(skullGeo, skinMat)));

  const jawGeo = geo(new THREE.SphereGeometry(0.16, 16, 14));
  jawGeo.scale(0.88, 0.92, 0.95);
  const jaw = setShadow(new THREE.Mesh(jawGeo, skinMat));
  jaw.position.set(0, -0.12, 0.06);
  headGroup.add(jaw);

  const nose = setShadow(new THREE.Mesh(geo(new THREE.ConeGeometry(0.036, 0.1, 10)), skinMat));
  nose.rotation.x = Math.PI / 2.2;
  nose.position.set(0, 0.01, 0.255);
  headGroup.add(nose);

  // Expressive eyes
  const eyeWhiteMat = track(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
  const pupilMat = track(new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  [-0.085, 0.085].forEach((ex) => {
    const sclera = new THREE.Mesh(geo(new THREE.SphereGeometry(0.034, 10, 10)), eyeWhiteMat);
    sclera.position.set(ex, 0.055, 0.218);
    headGroup.add(sclera);
    const pupil = new THREE.Mesh(geo(new THREE.SphereGeometry(0.02, 8, 8)), pupilMat);
    pupil.position.set(ex, 0.055, 0.245);
    headGroup.add(pupil);
  });

  // Crimson Explorer Bandana + Dual Fluttering Wind Tails
  const headband = setShadow(new THREE.Mesh(geo(new THREE.TorusGeometry(0.242, 0.038, 10, 24)), bandanaMat));
  headband.rotation.x = Math.PI / 2 - 0.12;
  headband.scale.set(0.98, 1.06, 1.15);
  headband.position.set(0, 0.1, -0.01);
  headGroup.add(headband);

  const tailGeo = geo(new THREE.PlaneGeometry(0.085, 0.34, 1, 4));
  tailGeo.translate(0, -0.17, 0);
  const bandanaL = new THREE.Mesh(tailGeo, track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6, side: THREE.DoubleSide })));
  bandanaL.position.set(-0.07, 0.08, -0.26);
  bandanaL.rotation.x = 1.05;
  bandanaL.rotation.z = -0.22;
  headGroup.add(bandanaL);

  const bandanaR = new THREE.Mesh(tailGeo, bandanaL.material);
  bandanaR.position.set(0.07, 0.06, -0.26);
  bandanaR.rotation.x = 1.15;
  bandanaR.rotation.z = 0.26;
  headGroup.add(bandanaR);

  // Layered Swept Hair Crown & Tapered Tufts
  const hairCap = setShadow(new THREE.Mesh(geo(new THREE.SphereGeometry(0.255, 18, 16)), hairMat));
  hairCap.scale.set(1.0, 0.9, 1.1);
  hairCap.position.set(0, 0.14, -0.04);
  headGroup.add(hairCap);

  const tuftGeo = geo(new THREE.ConeGeometry(0.075, 0.25, 10));
  [
    { x: 0, y: 0.33, z: 0.07, rx: -0.45, rz: 0 },
    { x: -0.1, y: 0.31, z: -0.02, rx: -0.6, rz: 0.28 },
    { x: 0.1, y: 0.31, z: -0.02, rx: -0.6, rz: -0.28 },
    { x: -0.06, y: 0.28, z: -0.15, rx: -0.9, rz: 0.18 },
    { x: 0.06, y: 0.28, z: -0.15, rx: -0.9, rz: -0.18 }
  ].forEach((sp) => {
    const t = setShadow(new THREE.Mesh(tuftGeo, hairMat));
    t.position.set(sp.x, sp.y, sp.z);
    t.rotation.set(sp.rx, 0, sp.rz);
    headGroup.add(t);
  });

  modelPivot.add(headGroup);

  // 3. Sculpted Articulated Legs (Capsule Trousers & Contoured Leather Boots)
  const createLeg = (isLeft) => {
    const hip = new THREE.Group();
    hip.position.set(isLeft ? -0.19 : 0.19, 0.88, 0);

    const thigh = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.135, 0.3, 8, 14)), trousersMat));
    thigh.position.y = -0.24;
    hip.add(thigh);

    const pocket = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.045, 0.1, 6, 10)), cargoMat));
    pocket.scale.set(0.6, 1.0, 1.3);
    pocket.position.set(isLeft ? -0.13 : 0.13, -0.24, 0.01);
    hip.add(pocket);

    const knee = new THREE.Group();
    knee.position.y = -0.49;
    hip.add(knee);

    const kneePad = setShadow(new THREE.Mesh(geo(new THREE.SphereGeometry(0.088, 12, 12)), cargoMat));
    kneePad.position.set(0, 0, 0.075);
    knee.add(kneePad);

    const bootShaft = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.11, 0.32, 8, 14)), leatherMat));
    bootShaft.position.y = -0.24;
    knee.add(bootShaft);

    const bootCuff = setShadow(new THREE.Mesh(geo(new THREE.TorusGeometry(0.115, 0.032, 8, 16)), darkLeatherMat));
    bootCuff.rotation.x = Math.PI / 2;
    bootCuff.position.y = -0.05;
    knee.add(bootCuff);

    const foot = new THREE.Group();
    foot.position.set(0, -0.49, 0.07);

    const bootBody = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.095, 0.2, 8, 14)), leatherMat));
    bootBody.rotation.x = Math.PI / 2;
    bootBody.scale.set(1.05, 1.0, 0.78);
    bootBody.position.set(0, 0.03, 0.02);
    foot.add(bootBody);

    const sole = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.098, 0.21, 6, 12)), soleMat));
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.08, 1.0, 0.35);
    sole.position.set(0, -0.035, 0.02);
    foot.add(sole);

    knee.add(foot);
    modelPivot.add(hip);
    return { hip, knee };
  };

  const leftLeg = createLeg(true);
  const rightLeg = createLeg(false);

  // 4. Sculpted Muscular Capsule Arms + Fingerless Leather Gloves
  const createArm = (isLeft) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(isLeft ? -0.39 : 0.39, 1.73, 0);

    const sleeve = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.118, 0.14, 8, 14)), shirtMat));
    sleeve.position.y = -0.07;
    shoulder.add(sleeve);

    const bicep = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.098, 0.24, 8, 14)), skinMat));
    bicep.position.y = -0.24;
    shoulder.add(bicep);

    const elbow = new THREE.Group();
    elbow.position.y = -0.41;
    shoulder.add(elbow);

    const forearm = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.085, 0.22, 8, 14)), skinMat));
    forearm.position.y = -0.17;
    elbow.add(forearm);

    const wrap = setShadow(new THREE.Mesh(geo(new THREE.CylinderGeometry(0.086, 0.08, 0.09, 14)), darkLeatherMat));
    wrap.position.y = -0.29;
    elbow.add(wrap);

    const fist = setShadow(new THREE.Mesh(geo(new THREE.SphereGeometry(0.078, 12, 12)), leatherMat));
    fist.scale.set(0.95, 1.15, 0.9);
    fist.position.y = -0.38;
    elbow.add(fist);

    modelPivot.add(shoulder);
    return { shoulder, elbow };
  };

  const leftArm = createArm(true);
  const rightArm = createArm(false);

  // 5. Soft Ground Contact Shadow + Fever Multiplier Ground Aura
  const shadowMat = track(new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  }));
  const shadowGeo = geo(new THREE.PlaneGeometry(1.75, 2.3));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.03;
  root.add(shadow);

  const auraMat = track(new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0x34d399,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const auraGeo = geo(new THREE.PlaneGeometry(2.8, 2.8));
  auraGeo.rotateX(-Math.PI / 2);
  const feverAura = new THREE.Mesh(auraGeo, auraMat);
  feverAura.position.y = 0.04;
  root.add(feverAura);

  return {
    group: root,
    torso,
    head: headGroup,
    bandanaL,
    bandanaR,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    shadow,
    feverAura
  };
};

// Sculpted Demon Guardian Pursuer (Organic Gorilla Anatomy + Bone Skull + Snapping Jaw + Bounding Legs)
export const buildDemonGuardian = (glowTex, track) => {
  const root = new THREE.Group();
  const modelPivot = new THREE.Group();
  modelPivot.rotation.y = Math.PI;
  root.add(modelPivot);
  const mat = (opts) => track(new THREE.MeshStandardMaterial(opts));
  const geo = (g) => track(g);

  const furMat = mat({ color: 0x18181b, roughness: 0.92, metalness: 0.05 });
  const crestMat = mat({ color: 0x71717a, roughness: 0.78 });
  const boneMat = mat({ color: 0xf1f5f9, roughness: 0.42, metalness: 0.08 });
  const socketMat = track(new THREE.MeshBasicMaterial({ color: 0x050507 }));
  const eyeGlowMat = track(new THREE.MeshBasicMaterial({ color: 0x34d399 }));
  const fangMat = mat({ color: 0xfef3c7, roughness: 0.35 });

  const setShadow = (m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // Hunched Muscular Gorilla Back & Chest
  const backGeo = geo(new THREE.SphereGeometry(1.18, 22, 20));
  backGeo.scale(1.18, 1.05, 0.95);
  const back = setShadow(new THREE.Mesh(backGeo, furMat));
  back.position.set(0, 1.72, -0.18);
  modelPivot.add(back);

  // Silver dorsal fur ridge tufts
  for (let i = 0; i < 4; i++) {
    const spike = setShadow(new THREE.Mesh(geo(new THREE.ConeGeometry(0.18 - i * 0.025, 0.68, 10)), crestMat));
    spike.rotation.x = Math.PI / 3.2;
    spike.position.set(0, 2.7 - i * 0.25, 0.22 - i * 0.35);
    modelPivot.add(spike);
  }

  // Head & Bone Skull Mask
  const head = setShadow(new THREE.Mesh(geo(new THREE.SphereGeometry(0.66, 20, 18)), furMat));
  head.scale.set(1.02, 0.92, 1.12);
  head.position.set(0, 2.48, 0.56);
  modelPivot.add(head);

  const maskGroup = new THREE.Group();
  maskGroup.position.set(0, 2.46, 1.02);

  const cranium = setShadow(new THREE.Mesh(geo(new THREE.SphereGeometry(0.54, 18, 16)), boneMat));
  cranium.scale.set(0.95, 1.06, 0.55);
  maskGroup.add(cranium);

  // Sculpted Skull Snout (Capsule, NOT Cube!)
  const snout = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.2, 0.22, 8, 14)), boneMat));
  snout.rotation.z = Math.PI / 2;
  snout.position.set(0, -0.2, 0.16);
  maskGroup.add(snout);

  // Recessed Eye Sockets + Glowing Emerald Eyes + Additive Eye Halo
  const eyeHaloMat = track(new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0x10b981,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  [-0.19, 0.19].forEach((ex) => {
    const sock = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.125, 0.095, 0.12, 14)), socketMat);
    sock.rotation.x = Math.PI / 2;
    sock.position.set(ex, 0.07, 0.21);
    maskGroup.add(sock);

    const eye = new THREE.Mesh(geo(new THREE.SphereGeometry(0.068, 10, 10)), eyeGlowMat);
    eye.position.set(ex, 0.07, 0.25);
    maskGroup.add(eye);

    const halo = new THREE.Mesh(geo(new THREE.PlaneGeometry(0.45, 0.45)), eyeHaloMat);
    halo.position.set(ex, 0.07, 0.3);
    maskGroup.add(halo);
  });

  // Hinged Snapping Lower Jaw + Curved Ivory Fangs
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.28, 0.04);
  const lowerJaw = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.16, 0.2, 8, 12)), boneMat));
  lowerJaw.rotation.z = Math.PI / 2;
  lowerJaw.position.set(0, -0.1, 0.16);
  jawGroup.add(lowerJaw);

  [-0.15, 0.15].forEach((fx) => {
    const upperFang = setShadow(new THREE.Mesh(geo(new THREE.ConeGeometry(0.048, 0.24, 10)), fangMat));
    upperFang.position.set(fx, -0.35, 0.26);
    upperFang.rotation.x = Math.PI - 0.1;
    maskGroup.add(upperFang);

    const lowerFang = setShadow(new THREE.Mesh(geo(new THREE.ConeGeometry(0.04, 0.18, 8)), fangMat));
    lowerFang.position.set(fx * 0.85, -0.02, 0.28);
    jawGroup.add(lowerFang);
  });
  maskGroup.add(jawGroup);
  modelPivot.add(maskGroup);

  // Massive Pounding Gorilla Arms with Clawed Hands
  const createArm = (isLeft) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(isLeft ? -1.18 : 1.18, 1.85, 0.2);

    const deltoid = setShadow(new THREE.Mesh(geo(new THREE.SphereGeometry(0.44, 14, 14)), furMat));
    shoulder.add(deltoid);

    const bicep = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.28, 0.56, 8, 14)), furMat));
    bicep.position.y = -0.45;
    shoulder.add(bicep);

    const forearm = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.24, 0.62, 8, 14)), furMat));
    forearm.position.set(0, -0.98, 0.24);
    forearm.rotation.x = 0.45;
    shoulder.add(forearm);

    [-0.1, 0, 0.1].forEach((cx) => {
      const claw = setShadow(new THREE.Mesh(geo(new THREE.ConeGeometry(0.04, 0.2, 8)), fangMat));
      claw.rotation.x = Math.PI * 0.7;
      claw.position.set(cx, -1.32, 0.48);
      shoulder.add(claw);
    });

    modelPivot.add(shoulder);
    return shoulder;
  };

  // Bounding Gorilla Hind Legs
  const createLeg = (isLeft) => {
    const hip = new THREE.Group();
    hip.position.set(isLeft ? -0.58 : 0.58, 0.95, -0.2);
    const leg = setShadow(new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.24, 0.58, 8, 14)), furMat));
    leg.position.y = -0.42;
    hip.add(leg);
    modelPivot.add(hip);
    return hip;
  };

  return {
    group: root,
    jaw: jawGroup,
    leftArm: createArm(true),
    rightArm: createArm(false),
    leftLeg: createLeg(true),
    rightLeg: createLeg(false)
  };
};

// Track, Foliage, Coins & Obstacle Factory (Zero Runtime Geometry Creation)
export const createTempleSceneBuilders = (assets, quality, track) => {
  const geo = (g) => track(g);
  const mat = (m) => track(m);

  // Core PBR Materials
  const stonePathMat = mat(new THREE.MeshStandardMaterial({
    map: assets.stoneTex.map,
    bumpMap: assets.stoneTex.bumpMap,
    bumpScale: 0.065,
    roughnessMap: assets.stoneTex.roughnessMap,
    roughness: 0.78,
    metalness: 0.12
  }));

  const masonryMat = mat(new THREE.MeshStandardMaterial({
    map: assets.masonryTex.map,
    bumpMap: assets.masonryTex.bumpMap,
    bumpScale: 0.055,
    roughness: 0.85,
    metalness: 0.08
  }));

  const barkMat = mat(new THREE.MeshStandardMaterial({
    map: assets.barkTex.map,
    bumpMap: assets.barkTex.bumpMap,
    bumpScale: 0.06,
    roughness: 0.9,
    metalness: 0.04
  }));

  const cliffRockMat = mat(new THREE.MeshStandardMaterial({
    map: assets.cliffTex.map,
    bumpMap: assets.cliffTex.bumpMap,
    bumpScale: 0.09,
    roughness: 0.92,
    metalness: 0.03
  }));

  const palmLeafMat = mat(new THREE.MeshStandardMaterial({
    color: 0x166534,
    roughness: 0.56,
    metalness: 0.05,
    side: THREE.DoubleSide
  }));

  const mossMat = mat(new THREE.MeshStandardMaterial({ color: 0x164a1c, roughness: 0.92 }));
  const vineMat = mat(new THREE.MeshStandardMaterial({ color: 0x143d18, roughness: 0.92 }));
  const emeraldGemMat = mat(new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.85,
    roughness: 0.12,
    metalness: 0.85
  }));

  const coinMat = mat(new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x92400e,
    emissiveIntensity: 0.28,
    metalness: 0.92,
    roughness: 0.16
  }));

  const torchBronzeMat = mat(new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.45, metalness: 0.85 }));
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

  const steelSpikeMat = mat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.18 }));
  const emberStripMat = mat(new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.4,
    roughness: 0.25
  }));
  const ropeMat = mat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));

  // Shared Static Geometries
  const coinGeo = geo(createAztecCoinGeometry());
  const archGeo = geo(createStoneArchGeometry(4.35, 3.42, 1.35));
  const curvedLeafGeo = geo(createCurvedLeafGeometry(3.1, 0.85));

  const logGeo = geo(new THREE.CylinderGeometry(0.38, 0.44, 2.35, 16));
  logGeo.rotateZ(Math.PI / 2);
  const logStubGeo = geo(new THREE.CylinderGeometry(0.11, 0.16, 0.48, 10));

  const spikeBaseGeo = geo(new THREE.CapsuleGeometry(0.24, 1.65, 6, 12));
  spikeBaseGeo.rotateZ(Math.PI / 2);
  const spikeConeGeo = geo(new THREE.ConeGeometry(0.13, 0.74, 12));
  const emberBarGeo = geo(new THREE.CapsuleGeometry(0.04, 1.55, 4, 8));
  emberBarGeo.rotateZ(Math.PI / 2);

  const fireLintelGeo = geo(new THREE.CylinderGeometry(0.36, 0.36, 6.8, 12));
  fireLintelGeo.rotateZ(Math.PI / 2);
  const firePillarGeo = geo(new THREE.CylinderGeometry(0.28, 0.34, 2.4, 12));
  const fireTorusGeo = geo(new THREE.TorusGeometry(1.38, 0.18, 12, 24));
  const fireRingCoreGeo = geo(new THREE.TorusGeometry(1.38, 0.08, 8, 24));

  const brokenPlankGeo = geo(new THREE.BoxGeometry(0.95, 0.14, 1.5));
  const brokenEdgeSlabGeo = geo(new THREE.DodecahedronGeometry(0.65, 0));
  const brokenRopeGeo = geo(new THREE.CylinderGeometry(0.045, 0.045, 2.2, 8));

  const cornerWallGeo = geo(new THREE.BoxGeometry(8.2, 6.2, 1.6));
  const cornerChevronLeftGeo = geo(createChevronGeometry('left'));
  const cornerChevronRightGeo = geo(createChevronGeometry('right'));
  const cornerArrowMat = mat(new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.35
  }));

  // Curved Palm Trunk along Quadratic Curve
  const palmCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.45, 2.6, 0.15),
    new THREE.Vector3(1.1, 5.1, 0.35)
  );
  const palmTrunkGeo = geo(new THREE.TubeGeometry(palmCurve, 10, 0.24, 9, false));

  // Shared Torch, Pillar, Arch & Ruin Geometries (Zero duplicate allocations per chunk)
  // Teardrop organic flame profiles (Zero sharp cone silhouette)
  const makeTeardropGeo = (r, h) => geo(new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(r * 0.85, h * 0.14),
    new THREE.Vector2(r, h * 0.34),
    new THREE.Vector2(r * 0.62, h * 0.66),
    new THREE.Vector2(r * 0.22, h * 0.88),
    new THREE.Vector2(0.0, h)
  ], 14));
  const bowlGeo = geo(new THREE.CylinderGeometry(0.26, 0.13, 0.25, 14));
  const flameOuterGeo = makeTeardropGeo(0.18, 0.62);
  const flameInnerGeo = makeTeardropGeo(0.1, 0.42);
  const flameGlowPlaneGeo = geo(new THREE.PlaneGeometry(1.9, 1.9));
  const pillarPlinthGeo = geo(new THREE.CylinderGeometry(0.68, 0.76, 0.55, 8));
  const pillarShaftGeo = geo(new THREE.CylinderGeometry(0.42, 0.52, 3.6, 8));
  const pillarCapGeo = geo(new THREE.CylinderGeometry(0.66, 0.45, 0.45, 8));
  const totemGeo = geo(new THREE.CylinderGeometry(0.46, 0.54, 0.72, 8));
  const runeRingGeo = geo(new THREE.TorusGeometry(0.46, 0.05, 6, 12));
  const bracketGeo = geo(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 8));
  const keystoneGeo = geo(new THREE.OctahedronGeometry(0.42, 0));
  const vineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.14, -0.55, 0.08),
    new THREE.Vector3(0.1, -1.15, -0.05),
    new THREE.Vector3(-0.08, -1.75, 0.04)
  ]);
  const vineGeo = geo(new THREE.TubeGeometry(vineCurve, 10, 0.032, 6, false));
  const cliffGeo = geo(new THREE.IcosahedronGeometry(4.4, 2));
  // Smooth organic stratified canyon crags (Zero low-poly triangles)
  {
    const cPos = cliffGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const vx = cPos.getX(i);
      const vy = cPos.getY(i);
      const vz = cPos.getZ(i);
      const n = 1 + Math.sin(vx * 0.65 + vz * 0.85) * 0.16 + Math.cos(vy * 0.9 - vx * 0.45) * 0.14;
      cPos.setXYZ(i, vx * n, vy * (vy > 0 ? n * 1.15 : 0.78), vz * n);
    }
    cliffGeo.computeVertexNormals();
  }
  const ruinStepGeos = [0, 1, 2].map((t) => geo(new THREE.CylinderGeometry(6.5 - t * 1.8, 7.2 - t * 1.8, 2.6, 4)));

  // Animated torch flames registry so updateGame flickers them organically
  const animatedFlames = [];

  const createAztecCoin = () => {
    const mesh = new THREE.Mesh(coinGeo, coinMat);
    mesh.castShadow = quality === 'ultra';
    return mesh;
  };

  // Build Curved Realistic Tropical Palm Tree with 360° Radiating Canopy Fronds
  const buildPalmTree = (xPos, zOffset, leanSign) => {
    const g = new THREE.Group();
    g.position.set(xPos, -1.5, zOffset);
    g.scale.setScalar(0.95 + Math.random() * 0.35);
    g.rotation.y = leanSign > 0 ? Math.PI : 0;

    const trunk = new THREE.Mesh(palmTrunkGeo, barkMat);
    g.add(trunk);

    const crown = new THREE.Group();
    crown.position.set(1.1, 5.05, 0.35);
    const frondCount = quality === 'performance' ? 6 : 9;
    for (let f = 0; f < frondCount; f++) {
      const hub = new THREE.Group();
      hub.rotation.y = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.15;
      const frond = new THREE.Mesh(curvedLeafGeo, palmLeafMat);
      frond.rotation.x = 1.28 + (f % 3) * 0.16;
      hub.add(frond);
      crown.add(hub);
    }
    g.add(crown);
    return g;
  };

  // Build Sculpted Stone Pillar + Brazier + Animated Fire
  const addSculptedTorchPillar = (chunk, xPos, hasTotem = true) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(xPos, 0, 0);

    const plinth = new THREE.Mesh(pillarPlinthGeo, masonryMat);
    plinth.position.y = 0.25;
    plinth.receiveShadow = true;
    pGroup.add(plinth);

    const shaft = new THREE.Mesh(pillarShaftGeo, masonryMat);
    shaft.position.y = 2.05;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pGroup.add(shaft);

    const capital = new THREE.Mesh(pillarCapGeo, masonryMat);
    capital.position.y = 3.95;
    pGroup.add(capital);

    if (hasTotem) {
      const totem = new THREE.Mesh(totemGeo, masonryMat);
      totem.position.y = 4.48;
      const runeRing = new THREE.Mesh(runeRingGeo, emeraldGemMat);
      runeRing.rotation.x = Math.PI / 2;
      runeRing.position.y = 4.52;
      pGroup.add(totem);
      pGroup.add(runeRing);
    }

    // Wall-mounted bronze fire brazier facing track
    const inward = xPos > 0 ? -0.58 : 0.58;
    const brazier = new THREE.Group();
    brazier.position.set(inward, 2.35, 0);

    const bracket = new THREE.Mesh(bracketGeo, torchBronzeMat);
    bracket.rotation.z = Math.PI / 2;
    bracket.position.x = -inward * 0.45;
    brazier.add(bracket);

    brazier.add(new THREE.Mesh(bowlGeo, torchBronzeMat));

    const outerF = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    outerF.position.y = 0.34;
    brazier.add(outerF);

    const innerF = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    innerF.position.y = 0.25;
    brazier.add(innerF);

    const halo = new THREE.Mesh(flameGlowPlaneGeo, torchGlowMat);
    halo.position.set(0, 0.38, 0.05);
    brazier.add(halo);

    animatedFlames.push({ outerF, innerF, halo, phase: Math.random() * 10 });
    pGroup.add(brazier);
    chunk.add(pGroup);
  };

  // Build Track Chunk (Supports Switching Between Solid Bridge & Open Chasm Gap!)
  const CHUNK_LENGTH = 24;
  const solidFloorGeo = geo(new THREE.BoxGeometry(6.8, 1.35, CHUNK_LENGTH));
  const splitFloorGeo = geo(new THREE.BoxGeometry(6.8, 1.35, 8.6)); // leaves a 6.8u open canyon chasm in the center!
  const pierGeo = geo(new THREE.BoxGeometry(5.6, 8.8, CHUNK_LENGTH * 0.92));
  const splitPierGeo = geo(new THREE.BoxGeometry(5.6, 8.8, 7.6));
  const curbGeo = geo(new THREE.CylinderGeometry(0.36, 0.44, CHUNK_LENGTH, 10));
  curbGeo.rotateX(Math.PI / 2);

  const createTrackChunk = (zPos, chunkIndex) => {
    const chunk = new THREE.Group();
    chunk.position.z = zPos;

    // 1. Solid Roadway Group (Hidden when chunk has an open broken_gap!)
    const solidDeck = new THREE.Group();
    const floor = new THREE.Mesh(solidFloorGeo, stonePathMat);
    floor.position.y = -0.68;
    floor.receiveShadow = true;
    solidDeck.add(floor);

    const pier = new THREE.Mesh(pierGeo, masonryMat);
    pier.position.y = -5.65;
    solidDeck.add(pier);
    chunk.add(solidDeck);

    // 2. Chasm Split Deck Group (Reveals genuine open drop into canyon water!)
    const chasmDeck = new THREE.Group();
    chasmDeck.visible = false;
    const frontFloor = new THREE.Mesh(splitFloorGeo, stonePathMat);
    frontFloor.position.set(0, -0.68, 7.7);
    frontFloor.receiveShadow = true;
    const backFloor = new THREE.Mesh(splitFloorGeo, stonePathMat);
    backFloor.position.set(0, -0.68, -7.7);
    backFloor.receiveShadow = true;
    chasmDeck.add(frontFloor, backFloor);

    const frontPier = new THREE.Mesh(splitPierGeo, masonryMat);
    frontPier.position.set(0, -5.65, 8.1);
    const backPier = new THREE.Mesh(splitPierGeo, masonryMat);
    backPier.position.set(0, -5.65, -8.1);
    chasmDeck.add(frontPier, backPier);
    chunk.add(chasmDeck);

    // 3. Sculpted Octagonal Bridge Curbs
    const leftCurb = new THREE.Mesh(curbGeo, masonryMat);
    leftCurb.position.set(-3.55, 0.25, 0);
    leftCurb.receiveShadow = true;
    const rightCurb = new THREE.Mesh(curbGeo, masonryMat);
    rightCurb.position.set(3.55, 0.25, 0);
    rightCurb.receiveShadow = true;
    chunk.add(leftCurb, rightCurb);

    // 4. Fluted Pillars + Animated Fire Braziers
    addSculptedTorchPillar(chunk, -3.5, true);
    addSculptedTorchPillar(chunk, 3.5, true);

    // 5. Overhead Rounded Stone Archway Portal every 4th chunk
    if (chunkIndex % 4 === 0) {
      const arch = new THREE.Group();
      const archCurveMesh = new THREE.Mesh(archGeo, masonryMat);
      archCurveMesh.position.set(0, 3.65, 0);
      archCurveMesh.castShadow = true;
      arch.add(archCurveMesh);

      const keystoneGem = new THREE.Mesh(keystoneGeo, emeraldGemMat);
      keystoneGem.position.set(0, 7.55, 0.72);
      arch.add(keystoneGem);

      // Organic curved jungle liana vines hanging softly from outer arch edges
      [-2.85, 2.85].forEach((vx, idx) => {
        const vine = new THREE.Mesh(vineGeo, vineMat);
        vine.scale.setScalar(0.85 + idx * 0.18);
        vine.position.set(vx, 5.85, 0.65);
        arch.add(vine);
      });

      chunk.add(arch);
    }

    // 6. Canyon Jungle Cliffs, Palm Trees & Distant Mayan Ruins
    const side = chunkIndex % 2 === 0 ? -1 : 1;
    chunk.add(buildPalmTree(side * (9.5 + (chunkIndex % 3) * 1.4), -3, side));
    if (quality !== 'performance') {
      chunk.add(buildPalmTree(-side * (11 + (chunkIndex % 2) * 2), 4, -side));
    }

    // Smooth Stratified Mossy Canyon Cliff
    const cliff = new THREE.Mesh(cliffGeo, cliffRockMat);
    const cs = 1.0 + (chunkIndex % 3) * 0.2;
    cliff.scale.set(1.35 * cs, 1.4 * cs, 1.25 * cs);
    cliff.rotation.y = chunkIndex * 1.1;
    cliff.position.set(side * (21.5 + (chunkIndex % 3) * 2.5), -3.2, 0);
    chunk.add(cliff);

    // Distant Stepped Temple Ruin Silhouette on alternating chunks
    if (chunkIndex % 3 === 1) {
      const ruin = new THREE.Group();
      ruin.position.set(-side * 28, -4.5, -4);
      for (let t = 0; t < 3; t++) {
        const step = new THREE.Mesh(ruinStepGeos[t], masonryMat);
        step.rotation.y = Math.PI / 4;
        step.position.y = t * 2.5;
        ruin.add(step);
      }
      chunk.add(ruin);
    }

    chunk.userData = {
      solidDeck,
      chasmDeck,
      setHasChasm(hasChasm) {
        solidDeck.visible = !hasChasm;
        chasmDeck.visible = hasChasm;
      }
    };

    return chunk;
  };

  // Build Detailed AAA Obstacles
  const buildObstacle = (type) => {
    const mesh = new THREE.Group();

    if (type === 'log') {
      const body = new THREE.Mesh(logGeo, barkMat);
      body.castShadow = true;
      body.receiveShadow = true;
      mesh.add(body);

      const stub = new THREE.Mesh(logStubGeo, barkMat);
      stub.position.set(0.42, 0.34, 0.08);
      stub.rotation.z = -0.55;
      mesh.add(stub);

      // Moss cushion & fern sprout on log
      const mossCap = new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.14, 0.85, 6, 8)), mossMat);
      mossCap.rotation.z = Math.PI / 2;
      mossCap.position.set(-0.25, 0.34, 0.04);
      mesh.add(mossCap);

      const sprout = new THREE.Mesh(curvedLeafGeo, palmLeafMat);
      sprout.scale.setScalar(0.32);
      sprout.position.set(0.5, 0.42, 0);
      sprout.rotation.set(0.35, 0.6, 0.4);
      mesh.add(sprout);
    } else if (type === 'spikes') {
      const base = new THREE.Mesh(spikeBaseGeo, masonryMat);
      base.position.y = 0.24;
      base.castShadow = true;
      base.receiveShadow = true;
      mesh.add(base);

      const emberBar = new THREE.Mesh(emberBarGeo, emberStripMat);
      emberBar.position.set(0, 0.24, 0.23);
      mesh.add(emberBar);

      for (let s = -3; s <= 3; s += 2) {
        const sp = new THREE.Mesh(spikeConeGeo, steelSpikeMat);
        sp.position.set(s * 0.24, 0.72, 0);
        sp.castShadow = true;
        mesh.add(sp);
      }
    } else if (type === 'fire_ring') {
      const leftP = new THREE.Mesh(firePillarGeo, masonryMat);
      leftP.position.set(-3.15, 1.2, 0);
      const rightP = new THREE.Mesh(firePillarGeo, masonryMat);
      rightP.position.set(3.15, 1.2, 0);
      const lintel = new THREE.Mesh(fireLintelGeo, masonryMat);
      lintel.position.set(0, 2.25, 0);
      lintel.castShadow = true;
      mesh.add(leftP, rightP, lintel);

      const outerFlame = new THREE.Mesh(fireTorusGeo, flameOuterMat);
      outerFlame.position.set(0, 1.85, 0);
      const coreFlame = new THREE.Mesh(fireRingCoreGeo, flameInnerMat);
      coreFlame.position.set(0, 1.85, 0);
      const fireGlow = new THREE.Mesh(geo(new THREE.PlaneGeometry(4.4, 4.4)), torchGlowMat);
      fireGlow.position.set(0, 1.85, 0.12);
      mesh.add(outerFlame, coreFlame, fireGlow);
      mesh.userData = { outerFlame, coreFlame };
    } else if (type === 'broken_gap') {
      // Jagged crumbled masonry ledge & dangling snapped ropes over the TRUE open chasm
      [-2.1, -0.7, 0.7, 2.1].forEach((x) => {
        const slabF = new THREE.Mesh(brokenEdgeSlabGeo, masonryMat);
        slabF.scale.set(1.1, 0.45, 0.7);
        slabF.position.set(x, -0.22, -3.2);
        const slabB = new THREE.Mesh(brokenEdgeSlabGeo, masonryMat);
        slabB.scale.set(1.1, 0.45, 0.7);
        slabB.position.set(x, -0.22, 3.2);
        mesh.add(slabF, slabB);
      });

      const plankL = new THREE.Mesh(brokenPlankGeo, barkMat);
      plankL.position.set(-1.3, -0.35, -2.5);
      plankL.rotation.set(0.55, 0.1, 0.12);
      const plankR = new THREE.Mesh(brokenPlankGeo, barkMat);
      plankR.position.set(1.3, -0.45, 2.5);
      plankR.rotation.set(-0.62, -0.08, -0.15);
      mesh.add(plankL, plankR);

      const rL = new THREE.Mesh(brokenRopeGeo, ropeMat);
      rL.position.set(-3.2, -0.9, 0);
      rL.rotation.z = 0.25;
      const rR = new THREE.Mesh(brokenRopeGeo, ropeMat);
      rR.position.set(3.2, -0.9, 0);
      rR.rotation.z = -0.25;
      mesh.add(rL, rR);
    }

    return mesh;
  };

  // Build 90-Degree Temple Corner Turn Intersection (Textured Masonry + Glowing Chevron + Side Causeway)
  const buildCornerTurn = (direction = 'right') => {
    const group = new THREE.Group();

    const wall = new THREE.Mesh(cornerWallGeo, masonryMat);
    wall.position.set(0, 2.4, 0.85);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // Pediment trim on sanctuary wall
    const topTrim = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.45, 0.45, 8.6, 8)), masonryMat);
    topTrim.rotation.z = Math.PI / 2;
    topTrim.position.set(0, 5.5, 0.85);
    group.add(topTrim);

    // Glowing Emerald-Gold Aztec Turn Chevron
    const chevronGeo = direction === 'right' ? cornerChevronRightGeo : cornerChevronLeftGeo;
    const chevron = new THREE.Mesh(chevronGeo, cornerArrowMat);
    chevron.position.set(0, 2.55, -0.05);
    group.add(chevron);

    // Side Causeway Branch extending 90 degrees with matching stone texture!
    const branchFloor = new THREE.Mesh(geo(new THREE.BoxGeometry(16, 1.35, 6.8)), stonePathMat);
    const branchOffsetX = direction === 'right' ? 8.2 : -8.2;
    branchFloor.position.set(branchOffsetX, -0.68, 0);
    branchFloor.receiveShadow = true;
    group.add(branchFloor);

    const branchPier = new THREE.Mesh(geo(new THREE.BoxGeometry(15.5, 8.8, 5.6)), masonryMat);
    branchPier.position.set(branchOffsetX, -5.65, 0);
    group.add(branchPier);

    addSculptedTorchPillar(group, -3.5, true);
    addSculptedTorchPillar(group, 3.5, true);

    return group;
  };

  return {
    CHUNK_LENGTH,
    animatedFlames,
    createAztecCoin,
    createTrackChunk,
    buildObstacle,
    buildCornerTurn,
    stonePathMat,
    masonryMat
  };
};
