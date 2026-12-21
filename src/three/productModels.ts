import * as THREE from 'three';
import type { Product3DType } from '../shared/catalog';
import {
  createBeautyJarLabelTexture,
  createContactShadowTexture,
  createHerringboneTexture,
  createSunglassesLensTexture,
  createTotePocketTexture,
  createWatchDialTexture,
} from './proceduralTextures';

export interface Interactive3DProductHandle {
  root: THREE.Group;
  setOpenAmount: (open01: number, elapsed: number) => void;
  dispose: () => void;
}

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function addContactShadow(parent: THREE.Group, radius = 1.65, y = -0.88): {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  tex: THREE.Texture;
} {
  const tex = createContactShadowTexture();
  const geo = new THREE.CircleGeometry(radius, 32);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  parent.add(mesh);
  return { geo, mat, tex };
}

function disposeGroupResources(
  root: THREE.Group,
  extras: Array<{ dispose: () => void }>,
) {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry?.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose());
      } else {
        m.material?.dispose();
      }
    }
  });
  extras.forEach((e) => e.dispose());
}

/**
 * 1. Reloj Cronógrafo Imperial Oro — matches the studio photograph:
 * clean pearl-ivory presentation box, cream velvet cushion, double-row
 * crystal pavé bezel, 3-subdial champagne face, and 3-piece Oyster bracelet.
 */
function buildWatchBoxModel(anisotropy: number, isSoftwareGl: boolean): Interactive3DProductHandle {
  const root = new THREE.Group();
  const shadow = addContactShadow(root, 1.85, -0.82);

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe3bd62,
    metalness: 0.94,
    roughness: 0.14,
    clearcoat: 0.65,
    anisotropy: 0.75,
  });
  const brushedGoldMat = new THREE.MeshStandardMaterial({
    color: 0xc59b43,
    metalness: 0.88,
    roughness: 0.32,
  });
  const boxPaperMat = new THREE.MeshStandardMaterial({
    color: 0xe5ddd0,
    roughness: 0.76,
    metalness: 0.02,
  });
  const boxInnerMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    roughness: 0.84,
    metalness: 0.01,
  });
  const velvetMat = new THREE.MeshPhysicalMaterial({
    color: 0xeee6d8,
    roughness: 0.94,
    metalness: 0.0,
    sheen: 0.9,
    sheenColor: new THREE.Color(0xfff9ee),
  });
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6f9fc,
    roughness: 0.05,
    metalness: 0.02,
    transparent: true,
    opacity: isSoftwareGl ? 0.06 : 0.85,
    transmission: isSoftwareGl ? 0 : 0.9,
    ior: 1.54,
    clearcoat: 1.0,
  });

  // Lower box walls & floor (clean square ivory presentation box matching photo)
  const boxGroup = new THREE.Group();
  boxGroup.position.y = -0.35;
  root.add(boxGroup);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.9), boxPaperMat);
  floor.position.y = -0.37;
  floor.receiveShadow = true;
  boxGroup.add(floor);

  const wallFront = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.56, 0.11), boxPaperMat);
  wallFront.position.set(0, -0.1, 0.895);
  const wallBack = wallFront.clone();
  wallBack.position.z = -0.895;
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 1.68), boxPaperMat);
  wallLeft.position.set(-0.895, -0.1, 0);
  const wallRight = wallLeft.clone();
  wallRight.position.x = 0.895;
  boxGroup.add(wallFront, wallBack, wallLeft, wallRight);

  // Subtle cream inner lip frame
  const innerRim = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.04, 1.74), boxInnerMat);
  innerRim.position.y = -0.26;
  boxGroup.add(innerRim);

  // Plush pillowed velvet cushion
  const cushion = new THREE.Mesh(
    new THREE.ExtrudeGeometry(makeRoundedRectShape(1.46, 1.46, 0.24), {
      depth: 0.34,
      bevelEnabled: true,
      bevelSegments: 5,
      bevelSize: 0.09,
      bevelThickness: 0.09,
    }),
    velvetMat,
  );
  cushion.rotation.x = Math.PI / 2;
  cushion.position.set(0, 0.1, 0);
  boxGroup.add(cushion);

  // Watch assembly (rises gently when box opens)
  const watchGroup = new THREE.Group();
  watchGroup.position.set(0, 0.19, 0);
  watchGroup.rotation.x = -0.16;
  boxGroup.add(watchGroup);

  // Sculpted lugs, flush end-links & 3-segment Oyster bracelet links hugging the pillow
  for (const dir of [-1, 1]) {
    for (const sx of [-0.21, 0.21]) {
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.13, 0.24), goldMat);
      lug.position.set(sx, -0.005, dir * 0.49);
      lug.rotation.x = dir * 0.14;
      watchGroup.add(lug);
    }

    const endLink = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.09, 0.16), brushedGoldMat);
    endLink.position.set(0, -0.012, dir * 0.5);
    endLink.rotation.x = dir * 0.16;
    watchGroup.add(endLink);

    for (let s = 0; s < 3; s++) {
      const linkZ = dir * (0.555 + s * 0.082);
      const linkY = -0.025 - s * 0.044;
      const rotX = dir * (0.28 + s * 0.19);

      // Left & right satin brushed outer links + raised mirror-polished center link
      for (const sideX of [-0.145, 0.145]) {
        const sideLink = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.072, 0.145), brushedGoldMat);
        sideLink.position.set(sideX, linkY, linkZ);
        sideLink.rotation.x = rotX;
        watchGroup.add(sideLink);
      }
      const centerLink = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.082, 0.15), goldMat);
      centerLink.position.set(0, linkY + 0.004, linkZ);
      centerLink.rotation.x = rotX;
      watchGroup.add(centerLink);
    }
  }

  // Watch case
  const caseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.54, 0.16, 48), goldMat);
  watchGroup.add(caseRing);

  // Chamfered bezel channel
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.062, 18, 56), goldMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.y = 0.084;
  watchGroup.add(bezel);

  // Double staggered row of sparkling pavé crystals matching photo
  const gemGeo = new THREE.OctahedronGeometry(0.018, 0);
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0.15,
    clearcoat: 1,
  });
  const innerCount = 42;
  const outerCount = 50;
  const gems = new THREE.InstancedMesh(gemGeo, gemMat, innerCount + outerCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < innerCount; i++) {
    const a = (i / innerCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.445, 0.135, Math.sin(a) * 0.445);
    dummy.rotation.set(0.2, -a, 0);
    dummy.updateMatrix();
    gems.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < outerCount; i++) {
    const a = ((i + 0.5) / outerCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.492, 0.125, Math.sin(a) * 0.492);
    dummy.rotation.set(-0.2, -a, 0);
    dummy.updateMatrix();
    gems.setMatrixAt(innerCount + i, dummy.matrix);
  }
  gems.computeBoundingSphere();
  watchGroup.add(gems);

  // Champagne sunburst dial
  const dialTex = createWatchDialTexture(anisotropy);
  const dialMat = new THREE.MeshStandardMaterial({
    map: dialTex,
    roughness: 0.34,
    metalness: 0.25,
  });
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 48), dialMat);
  dial.position.y = 0.078;
  watchGroup.add(dial);

  // Baton hands with luminous white inlay
  const lumeMat = new THREE.MeshStandardMaterial({ color: 0xfbf8ee, roughness: 0.35 });
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.22), goldMat);
  hourHand.position.set(0.04, 0.102, -0.07);
  hourHand.rotation.y = -0.35;
  const hourLume = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.16), lumeMat);
  hourLume.position.copy(hourHand.position);
  hourLume.rotation.copy(hourHand.rotation);

  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.32), goldMat);
  minHand.position.set(0.09, 0.107, -0.05);
  minHand.rotation.y = -0.95;
  const minLume = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.016, 0.24), lumeMat);
  minLume.position.copy(minHand.position);
  minLume.rotation.copy(minHand.rotation);

  const secondHandPivot = new THREE.Group();
  secondHandPivot.position.y = 0.114;
  const secHand = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.01, 0.35), brushedGoldMat);
  secHand.position.z = -0.11;
  secondHandPivot.add(secHand);
  watchGroup.add(hourHand, hourLume, minHand, minLume, secondHandPivot);

  // Knurled crown & round chronograph pushers
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.085, 20), goldMat);
  crown.rotation.z = Math.PI / 2;
  crown.position.set(0.555, 0, 0);
  const pusherTop = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.075, 16), goldMat);
  pusherTop.rotation.z = Math.PI / 2;
  pusherTop.position.set(0.52, 0, -0.21);
  const pusherBot = pusherTop.clone();
  pusherBot.position.z = 0.21;
  watchGroup.add(crown, pusherTop, pusherBot);

  // Sapphire crystal
  const crystal = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.024, 40), crystalMat);
  crystal.position.y = 0.128;
  watchGroup.add(crystal);

  // Hinged lid matching box aesthetic
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.22, -0.92);
  boxGroup.add(lidPivot);

  const lidTop = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 1.94), boxPaperMat);
  lidTop.position.set(0, 0.11, 0.92);
  lidTop.castShadow = true;
  const lidInnerLining = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.04, 1.76), velvetMat);
  lidInnerLining.position.set(0, 0.01, 0.92);
  lidPivot.add(lidTop, lidInnerLining);

  return {
    root,
    setOpenAmount: (open01: number, elapsed: number) => {
      lidPivot.rotation.x = -open01 * 1.78;
      watchGroup.position.y = 0.19 + open01 * 0.2;
      watchGroup.rotation.x = -0.16 + open01 * 0.24;
      secondHandPivot.rotation.y = -elapsed * 0.65;
    },
    dispose: () => disposeGroupResources(root, [dialTex, shadow.tex]),
  };
}

/**
 * 2. Bolso Tote Atelier Cognac — matches the studio photograph:
 * woven taupe-olive herringbone body, cognac top piping, rounded-teardrop handle
 * anchor tabs, notched front leather pocket with "LEATHER FASHION & BAGS" stamp,
 * silver ring & 3 distinct wooden-bead charm strands.
 */
function buildToteBagModel(anisotropy: number): Interactive3DProductHandle {
  const root = new THREE.Group();
  const shadow = addContactShadow(root, 1.75, -0.92);
  const weave = createHerringboneTexture(anisotropy);
  const pocketTex = createTotePocketTexture(anisotropy);

  const bodyMat = new THREE.MeshStandardMaterial({
    map: weave.map,
    bumpMap: weave.bumpMap,
    bumpScale: 0.028,
    roughness: 0.78,
    metalness: 0.03,
  });
  const cognacMat = new THREE.MeshStandardMaterial({
    color: 0x67371d,
    roughness: 0.4,
    metalness: 0.06,
  });
  const pocketMat = new THREE.MeshStandardMaterial({
    map: pocketTex,
    roughness: 0.42,
    metalness: 0.05,
  });
  const hardwareMat = new THREE.MeshPhysicalMaterial({
    color: 0xdce0e4,
    metalness: 0.95,
    roughness: 0.14,
    clearcoat: 0.45,
  });
  const pouchMat = new THREE.MeshStandardMaterial({
    color: 0x7a4829,
    roughness: 0.56,
    metalness: 0.05,
  });

  const bag = new THREE.Group();
  bag.position.y = -0.2;
  root.add(bag);

  // Softly rounded trapezoid tote body
  const trapShape = new THREE.Shape();
  trapShape.moveTo(-0.74, -0.66);
  trapShape.lineTo(0.74, -0.66);
  trapShape.quadraticCurveTo(0.8, -0.66, 0.82, -0.58);
  trapShape.lineTo(0.96, 0.52);
  trapShape.quadraticCurveTo(0.96, 0.57, 0.91, 0.57);
  trapShape.lineTo(-0.91, 0.57);
  trapShape.quadraticCurveTo(-0.96, 0.57, -0.96, 0.52);
  trapShape.lineTo(-0.82, -0.58);
  trapShape.quadraticCurveTo(-0.8, -0.66, -0.74, -0.66);

  const mainBody = new THREE.Mesh(
    new THREE.ExtrudeGeometry(trapShape, {
      depth: 0.62,
      bevelEnabled: true,
      bevelSegments: 4,
      bevelSize: 0.045,
      bevelThickness: 0.045,
    }),
    bodyMat,
  );
  mainBody.position.z = -0.31;
  mainBody.castShadow = true;
  bag.add(mainBody);

  // Cognac top edge piping
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.055, 0.72), cognacMat);
  rim.position.y = 0.575;
  bag.add(rim);

  // Notched front cognac leather pocket matching photo
  const pocketPivot = new THREE.Group();
  pocketPivot.position.set(0, -0.58, 0.355);
  bag.add(pocketPivot);

  const pW = 1.24;
  const pH = 0.74;
  const notchShape = new THREE.Shape();
  notchShape.moveTo(-pW / 2 + 0.1, 0);
  notchShape.lineTo(pW / 2 - 0.1, 0);
  notchShape.quadraticCurveTo(pW / 2, 0, pW / 2, 0.1);
  notchShape.lineTo(pW / 2, pH);
  notchShape.lineTo(0.14, pH);
  notchShape.quadraticCurveTo(0, pH - 0.09, -0.14, pH);
  notchShape.lineTo(-pW / 2, pH);
  notchShape.lineTo(-pW / 2, 0.1);
  notchShape.quadraticCurveTo(-pW / 2, 0, -pW / 2 + 0.1, 0);

  const pocketGeo = new THREE.ExtrudeGeometry(notchShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.015,
    bevelThickness: 0.015,
  });
  // Normalize UVs on front pocket for crisp gold foil stamp mapping
  const uvAttr = pocketGeo.attributes.uv;
  const posAttr = pocketGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    uvAttr.setXY(i, (px + pW / 2) / pW, py / pH);
  }
  uvAttr.needsUpdate = true;

  const pocket = new THREE.Mesh(pocketGeo, pocketMat);
  pocketPivot.add(pocket);

  // Tall tubular handles matching photo arch
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.46, 0.38, 0),
    new THREE.Vector3(-0.44, 1.05, 0),
    new THREE.Vector3(0, 1.32, 0),
    new THREE.Vector3(0.44, 1.05, 0),
    new THREE.Vector3(0.46, 0.38, 0),
  ]);
  const handleGeo = new THREE.TubeGeometry(handleCurve, 32, 0.04, 14, false);
  const handleFront = new THREE.Mesh(handleGeo, cognacMat);
  handleFront.position.z = 0.33;
  const handleBack = new THREE.Mesh(handleGeo, cognacMat);
  handleBack.position.z = -0.33;
  bag.add(handleFront, handleBack);

  // Rounded-teardrop handle anchor patches
  const tabGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(0.16, 0.34, 0.075), {
    depth: 0.035,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.01,
    bevelThickness: 0.01,
  });
  for (const sx of [-0.46, 0.46]) {
    for (const sz of [0.34, -0.375]) {
      const tab = new THREE.Mesh(tabGeo, cognacMat);
      tab.position.set(sx, 0.3, sz);
      bag.add(tab);
    }
  }

  // Polished silver ring around left front handle + 3 distinct wooden bead strands
  const charmPivot = new THREE.Group();
  charmPivot.position.set(-0.46, 0.44, 0.375);
  bag.add(charmPivot);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 14, 28), hardwareMat);
  charmPivot.add(ring);

  const strandPalettes = [
    [0xd59d33, 0xd59d33, 0x4b2b18, 0xd59d33, 0x3b2112], // Mustard-ochre & dark espresso
    [0x4b2b18, 0x371d0f, 0x5c361f, 0x371d0f, 0x4b2b18], // Dark walnut
    [0xe7dec6, 0xefe7d3, 0xe2d7bc, 0xe7dec6, 0xdcd0b2], // Cream-bone ivory
  ];
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x623b24, roughness: 0.8 });

  for (let strand = 0; strand < 3; strand++) {
    const sx = (strand - 1) * 0.115;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.72, 6), cordMat);
    cord.position.set(sx, -0.38, 0.03);
    charmPivot.add(cord);

    for (let b = 0; b < 5; b++) {
      const beadMat = new THREE.MeshStandardMaterial({
        color: strandPalettes[strand][b],
        roughness: 0.32,
        metalness: 0.04,
      });
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 14), beadMat);
      bead.position.set(sx, -0.17 - b * 0.105, 0.03);
      charmPivot.add(bead);
    }
  }

  // Sleek cognac-trimmed zipper organizer tucked subtly inside the upper mouth
  const interiorPouch = new THREE.Group();
  interiorPouch.position.set(0, 0.24, 0);
  bag.add(interiorPouch);

  const pouchBody = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 0.42), pouchMat);
  const pouchZipper = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.045, 0.065), hardwareMat);
  pouchZipper.position.y = 0.18;
  interiorPouch.add(pouchBody, pouchZipper);

  return {
    root,
    setOpenAmount: (open01: number, elapsed: number) => {
      handleFront.rotation.x = open01 * 0.24;
      handleBack.rotation.x = -open01 * 0.24;
      pocketPivot.rotation.x = open01 * 0.16;
      interiorPouch.position.y = 0.22 + open01 * 0.28;
      charmPivot.rotation.z = Math.sin(elapsed * 1.6) * 0.07 + open01 * 0.1;
    },
    dispose: () =>
      disposeGroupResources(root, [weave.map, weave.bumpMap, pocketTex, shadow.tex]),
  };
}

/**
 * 3. Máscara Capilar Baba de Quiabo Premium — matches the Coiffer jar photo:
 * light pistachio-sage body with embossed 5-point star bands, vibrant green label
 * with gold pinstripes, okra botanical artwork & rear barcode, and wide mirror-gold screw cap.
 */
function buildBeautyJarModel(anisotropy: number): Interactive3DProductHandle {
  const root = new THREE.Group();
  const shadow = addContactShadow(root, 1.45, -0.9);
  const labelTex = createBeautyJarLabelTexture(anisotropy);

  const jarBodyMat = new THREE.MeshPhysicalMaterial({
    map: labelTex.map,
    bumpMap: labelTex.bumpMap,
    bumpScale: 0.024,
    roughness: 0.38,
    metalness: 0.03,
    clearcoat: 0.42,
    clearcoatRoughness: 0.18,
  });
  const pistachioPlasticMat = new THREE.MeshStandardMaterial({
    color: 0x8db65e,
    roughness: 0.36,
    metalness: 0.04,
  });
  const goldCapMat = new THREE.MeshPhysicalMaterial({
    color: 0xc99c3c,
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.68,
    anisotropy: 0.8,
  });
  const creamMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf4de,
    roughness: 0.16,
    metalness: 0.0,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  });

  const jar = new THREE.Group();
  jar.position.y = -0.14;
  root.add(jar);

  // Cylinder wrapper oriented so label front faces camera (+Z / +X diagonal)
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.76, 0.74, 1.32, 56, 1, true),
    jarBodyMat,
  );
  body.rotation.y = Math.PI;
  body.castShadow = true;
  jar.add(body);

  // Bottom & threaded neck
  const bottomDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.72, 0.08, 48),
    pistachioPlasticMat,
  );
  bottomDisc.position.y = -0.66;
  const neckCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.71, 0.75, 0.16, 48),
    pistachioPlasticMat,
  );
  neckCollar.position.y = 0.66;
  jar.add(bottomDisc, neckCollar);

  // Glossy botanical cream swirl inside
  const creamBase = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.16, 36), creamMat);
  creamBase.position.y = 0.58;
  const creamSwirl = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 14, 32), creamMat);
  creamSwirl.rotation.x = Math.PI / 2;
  creamSwirl.position.y = 0.66;
  const creamPeak = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.16, 24), creamMat);
  creamPeak.position.y = 0.73;
  jar.add(creamBase, creamSwirl, creamPeak);

  // Wide mirror-gold screw cap matching photo proportions
  const lidGroup = new THREE.Group();
  lidGroup.position.y = 0.8;
  jar.add(lidGroup);

  const capMain = new THREE.Mesh(new THREE.CylinderGeometry(0.775, 0.775, 0.36, 56), goldCapMat);
  capMain.castShadow = true;
  const capTopBevel = new THREE.Mesh(new THREE.TorusGeometry(0.745, 0.03, 12, 56), goldCapMat);
  capTopBevel.rotation.x = Math.PI / 2;
  capTopBevel.position.y = 0.175;
  lidGroup.add(capMain, capTopBevel);

  return {
    root,
    setOpenAmount: (open01: number) => {
      lidGroup.position.y = 0.8 + open01 * 0.78;
      lidGroup.rotation.y = open01 * Math.PI * 1.5;
      lidGroup.rotation.z = open01 * 0.12;
    },
    dispose: () =>
      disposeGroupResources(root, [labelTex.map, labelTex.bumpMap, shadow.tex]),
  };
}

/**
 * 4. Gafas Retro Ébano & Marfil — matches all 4 angle views:
 * round glossy cream-ivory acetate rims, molded nose pads, double-black-striped
 * outer endpiece lug brackets, gradient plum-brown lenses, and translucent burgundy paddle temples.
 */
function buildSunglassesModel(anisotropy: number, isSoftwareGl: boolean): Interactive3DProductHandle {
  const root = new THREE.Group();
  const shadow = addContactShadow(root, 1.85, -0.78);
  const lensTex = createSunglassesLensTexture(anisotropy);

  const ivoryAcetateMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7f5f0,
    roughness: 0.12,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const blackAccentMat = new THREE.MeshStandardMaterial({
    color: 0x171516,
    roughness: 0.25,
    metalness: 0.25,
  });
  const burgundyTempleMat = new THREE.MeshPhysicalMaterial({
    color: 0x5d111d,
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 0.95,
    transparent: true,
    opacity: 0.92,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    map: lensTex,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.82 : 0.86,
  });
  const metalHingeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4d8,
    metalness: 0.92,
    roughness: 0.18,
  });

  const frame = new THREE.Group();
  frame.position.set(0, 0.06, 0.35);
  root.add(frame);

  // Left & right round rims, gradient lenses, nose pads & signature black-striped endpiece clamps
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.058, 22, 56), ivoryAcetateMat);
    rim.position.set(side * 0.56, 0, 0);
    frame.add(rim);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.022, 40), lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(side * 0.56, 0, 0);
    frame.add(lens);

    // Molded ivory nose pad on lower-inner rim (visible in Rear 3/4 view)
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), ivoryAcetateMat);
    pad.scale.set(0.65, 1.35, 0.48);
    pad.position.set(side * 0.18, -0.06, -0.04);
    pad.rotation.z = side * -0.22;
    frame.add(pad);

    // Signature vertical ivory endpiece lug + 2 crisp black horizontal accent stripes
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.095), ivoryAcetateMat);
    lug.position.set(side * 1.055, 0.02, -0.015);
    frame.add(lug);

    for (const sy of [-0.048, 0.088]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.024, 0.105), blackAccentMat);
      stripe.position.set(side * 1.055, sy, -0.015);
      frame.add(stripe);
    }

    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.11, 10), metalHingeMat);
    hinge.position.set(side * 1.055, 0.02, -0.075);
    frame.add(hinge);
  }

  // Sculpted curved ivory nose bridge
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.075, 0.01),
    new THREE.Vector3(0, 0.105, 0.025),
    new THREE.Vector3(0.14, 0.075, 0.01),
  ]);
  const bridge = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 14, 0.036, 12, false), ivoryAcetateMat);
  frame.add(bridge);

  // Left & right hinged translucent burgundy temple arms with curved paddle ear-tips
  const makeTemple = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.055, 0.02, -0.075);

    const armShape = new THREE.Shape();
    armShape.moveTo(0, 0.055);
    armShape.lineTo(0.85, 0.052);
    armShape.quadraticCurveTo(1.22, 0.048, 1.35, -0.03);
    armShape.quadraticCurveTo(1.46, -0.1, 1.54, -0.25);
    armShape.quadraticCurveTo(1.56, -0.28, 1.51, -0.29);
    armShape.quadraticCurveTo(1.45, -0.29, 1.38, -0.16);
    armShape.quadraticCurveTo(1.29, -0.045, 0.85, -0.045);
    armShape.lineTo(0, -0.05);
    armShape.closePath();

    const arm = new THREE.Mesh(
      new THREE.ExtrudeGeometry(armShape, {
        depth: 0.048,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.012,
        bevelThickness: 0.012,
      }),
      burgundyTempleMat,
    );
    arm.rotation.y = Math.PI / 2;
    arm.position.x = side * -0.024;
    pivot.add(arm);
    frame.add(pivot);
    return pivot;
  };

  const leftTemple = makeTemple(-1);
  const rightTemple = makeTemple(1);

  return {
    root,
    setOpenAmount: (open01: number) => {
      const foldAngle = (1 - open01) * 1.52;
      leftTemple.rotation.y = foldAngle;
      rightTemple.rotation.y = -foldAngle;
      frame.position.z = 0.15 + open01 * 0.25;
    },
    dispose: () => disposeGroupResources(root, [lensTex, shadow.tex]),
  };
}

export function createProduct3DModel(
  type: Product3DType,
  anisotropy: number,
  isSoftwareGl: boolean,
): Interactive3DProductHandle {
  switch (type) {
    case 'watch-box':
      return buildWatchBoxModel(anisotropy, isSoftwareGl);
    case 'tote-bag':
      return buildToteBagModel(anisotropy);
    case 'beauty-jar':
      return buildBeautyJarModel(anisotropy);
    case 'sunglasses':
      return buildSunglassesModel(anisotropy, isSoftwareGl);
  }
}
