import * as THREE from 'three';

export function createWatchDialTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx * 0.82, cy * 0.8, 16, cx, cy, size * 0.52);
  grad.addColorStop(0, '#F5DFA2');
  grad.addColorStop(0.55, '#D1A447');
  grad.addColorStop(1, '#9E7222');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Outer chapter track
  ctx.strokeStyle = 'rgba(60, 38, 10, 0.6)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  // Minute & hour ticks
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const r1 = isHour ? 200 : 212;
    const r2 = 222;
    ctx.strokeStyle = isHour ? '#3A2308' : 'rgba(58, 35, 8, 0.58)';
    ctx.lineWidth = isHour ? 4.5 : 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
    ctx.stroke();
  }

  // Sculpted metallic numerals 12, 2, 4, 8, 10 matching photo
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 40px Georgia, serif';
  const marks: Array<[number, string]> = [
    [12, '12'],
    [2, '2'],
    [4, '4'],
    [8, '8'],
    [10, '10'],
  ];
  for (const [hour, label] of marks) {
    const a = (hour / 12) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * 166;
    const y = cy + Math.sin(a) * 166;
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#3E2609';
    ctx.strokeText(label, x, y);
    ctx.fillStyle = '#E6C265';
    ctx.fillText(label, x, y);
  }

  // 3 chronograph subdials (3, 6, 9 o'clock)
  const subdials = [
    [cx - 72, cy + 4],
    [cx + 72, cy + 4],
    [cx, cy + 74],
  ];
  for (const [sx, sy] of subdials) {
    const subGrad = ctx.createRadialGradient(sx - 6, sy - 6, 4, sx, sy, 46);
    subGrad.addColorStop(0, '#F7E5AE');
    subGrad.addColorStop(1, '#CEAA5B');
    ctx.fillStyle = subGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, 43, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(84, 56, 16, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let t = 0; t < 12; t++) {
      const a = (t / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * 33, sy + Math.sin(a) * 33);
      ctx.lineTo(sx + Math.cos(a) * 41, sy + Math.sin(a) * 41);
      ctx.stroke();
    }

    ctx.strokeStyle = '#4B320D';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 16, sy - 20);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createHerringboneTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  cctx.fillStyle = '#92836B';
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#7A7A7A';
  bctx.fillRect(0, 0, size, size);

  const colW = 16;
  const rowH = 8;
  for (let y = 0; y < size; y += rowH) {
    for (let x = 0; x < size; x += colW) {
      const col = Math.floor(x / colW);
      const up = col % 2 === 0;
      cctx.strokeStyle = up ? '#A79982' : '#746753';
      cctx.lineWidth = 2.6;
      cctx.beginPath();
      if (up) {
        cctx.moveTo(x, y + rowH);
        cctx.lineTo(x + colW, y);
      } else {
        cctx.moveTo(x, y);
        cctx.lineTo(x + colW, y + rowH);
      }
      cctx.stroke();

      bctx.strokeStyle = up ? '#D4D4D4' : '#3E3E3E';
      bctx.lineWidth = 2.6;
      bctx.beginPath();
      if (up) {
        bctx.moveTo(x, y + rowH);
        bctx.lineTo(x + colW, y);
      } else {
        bctx.moveTo(x, y);
        bctx.lineTo(x + colW, y + rowH);
      }
      bctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.2, 3.2);
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.2, 3.2);

  return { map, bumpMap };
}

export function createTotePocketTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#6B3B21');
  grad.addColorStop(1, '#582D17');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle leather grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 650; i++) {
    ctx.fillRect((i * 73) % w, (i * 41) % h, 2, 2);
  }

  // Cream saddle-stitch perimeter
  ctx.strokeStyle = '#EADFCF';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 5]);
  ctx.strokeRect(18, 16, w - 36, h - 32);
  ctx.setLineDash([]);

  // Foil stamp matching the bag photo: LEATHER / FASHION & BAGS
  ctx.fillStyle = '#EFE1C2';
  ctx.textAlign = 'center';
  ctx.font = '600 18px sans-serif';
  ctx.fillText('LEATHER', w / 2, h - 72);
  ctx.font = '500 16px sans-serif';
  ctx.fillText('FASHION & BAGS', w / 2, h - 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, rOuter: number, rInner: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
}

export function createBeautyJarLabelTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d')!;

  // Light pistachio molded plastic jar top & bottom strips
  const jarGrad = ctx.createLinearGradient(0, 0, w, 0);
  jarGrad.addColorStop(0, '#80A854');
  jarGrad.addColorStop(0.5, '#9DC46D');
  jarGrad.addColorStop(1, '#80A854');
  ctx.fillStyle = jarGrad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  // Embossed 5-point stars on upper & lower pistachio plastic bands
  for (let i = 0; i < 24; i++) {
    const sx = (i + 0.5) * (w / 24);
    for (const sy of [46, h - 42]) {
      ctx.fillStyle = '#B5DC85';
      drawStar(ctx, sx, sy, 13, 5.5);
      ctx.fill();

      bctx.fillStyle = '#D8D8D8';
      drawStar(bctx, sx, sy, 13, 5.5);
      bctx.fill();
    }
  }

  // Main emerald-lime glossy label band (y = 88..434)
  const labelTop = 88;
  const labelH = 344;
  const lblGrad = ctx.createLinearGradient(0, labelTop, w, labelTop);
  lblGrad.addColorStop(0, '#2B8524');
  lblGrad.addColorStop(0.5, '#43A537');
  lblGrad.addColorStop(1, '#2B8524');
  ctx.fillStyle = lblGrad;
  ctx.fillRect(0, labelTop, w, labelH);

  // Metallic gold pinstripe borders around label
  ctx.fillStyle = '#E6CC7B';
  ctx.fillRect(0, labelTop, w, 4);
  ctx.fillRect(0, labelTop + labelH - 4, w, 4);
  bctx.fillStyle = '#A8A8A8';
  bctx.fillRect(0, labelTop, w, labelH);

  // Front label centered at w * 0.5
  const cx = w * 0.5;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#121E0C';
  ctx.font = '900 44px Georgia, serif';
  ctx.fillText('COIFFER', cx, 152);

  ctx.font = '800 32px sans-serif';
  ctx.fillText('MÁSCARA', cx, 192);
  ctx.font = '900 34px sans-serif';
  ctx.fillText('BABA DE QUIABO', cx, 230);
  ctx.font = '800 28px Georgia, serif';
  ctx.fillText('PREMIUM', cx, 265);

  // Left cream badge (100% Vegetal) & Right 20X highlight
  ctx.fillStyle = '#F7F3D8';
  ctx.beginPath();
  ctx.arc(cx - 122, 286, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#203812';
  ctx.font = '700 12px sans-serif';
  ctx.fillText('100%', cx - 122, 282);
  ctx.fillText('VEGETAL', cx - 122, 297);

  ctx.fillStyle = '#F2DC68';
  ctx.font = '900 34px sans-serif';
  ctx.fillText('20X', cx + 115, 314);
  ctx.fillStyle = '#EEF6DC';
  ctx.font = '600 14px sans-serif';
  ctx.fillText('Hidratação & Deslize', cx + 108, 282);

  // Botanical okra pods + cross-section star illustration
  ctx.fillStyle = '#73C24A';
  ctx.strokeStyle = '#2A5919';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx - 18, 344, 58, 14, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx + 22, 354, 52, 13, 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sliced okra cross-section
  ctx.fillStyle = '#B8E489';
  ctx.beginPath();
  ctx.arc(cx - 8, 368, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F4F8EC';
  ctx.font = '700 19px sans-serif';
  ctx.fillText('500g', cx + 70, 412);

  // Side/rear spec text & barcode
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(244, 250, 236, 0.88)';
  ctx.font = '600 15px sans-serif';
  for (let row = 0; row < 8; row++) {
    ctx.fillText('Extracto natural de quiabo · Nutrición capilar profunda', 42, 148 + row * 28);
  }

  // White barcode box on rear right
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(w - 190, 326, 132, 76);
  ctx.fillStyle = '#181615';
  for (let b = 0; b < 24; b++) {
    const bw = b % 3 === 0 ? 3 : 1.5;
    ctx.fillRect(w - 176 + b * 4.5, 336, bw, 46);
  }
  ctx.font = '600 11px monospace';
  ctx.fillText('7 898412 005009', w - 178, 396);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.anisotropy = anisotropy;
  return { map, bumpMap };
}

export function createSunglassesLensTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#271212');
  grad.addColorStop(0.55, '#422220');
  grad.addColorStop(1, '#6C433E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle curved studio softbox sheen
  const sheen = ctx.createLinearGradient(0, 0, size, size);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  sheen.addColorStop(0.35, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(24, 22, 21, 0.34)');
  grad.addColorStop(0.55, 'rgba(24, 22, 21, 0.12)');
  grad.addColorStop(1, 'rgba(24, 22, 21, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}
