import test from 'node:test';
import assert from 'node:assert/strict';
import { removeGreenStudioBackground } from './cutoutTexture';

test('removeGreenStudioBackground clears sage/emerald cloth while preserving white rim, burgundy temples, and brown lenses', () => {
  const w = 5;
  const h = 5;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 98;
    rgba[i * 4 + 1] = 122;
    rgba[i * 4 + 2] = 95;
    rgba[i * 4 + 3] = 255;
  }

  const setPx = (x: number, y: number, r: number, g: number, b: number) => {
    const o = (y * w + x) * 4;
    rgba[o] = r;
    rgba[o + 1] = g;
    rgba[o + 2] = b;
    rgba[o + 3] = 255;
  };

  setPx(2, 1, 245, 243, 238);
  setPx(2, 2, 64, 38, 34);
  setPx(2, 3, 92, 24, 34);

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0);
  assert.equal(rgba[(4 * w + 4) * 4 + 3], 0);
  assert.ok(rgba[(1 * w + 2) * 4 + 3] > 0);
  assert.ok(rgba[(2 * w + 2) * 4 + 3] > 0);
  assert.ok(rgba[(3 * w + 2) * 4 + 3] > 0);
});

test('removeGreenStudioBackground strips pale lit sage-green silk (RGB 168,186,165) while keeping ivory rims', () => {
  const w = 3;
  const h = 3;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 168;
    rgba[i * 4 + 1] = 186;
    rgba[i * 4 + 2] = 165;
    rgba[i * 4 + 3] = 255;
  }
  const c = 4 * 4;
  rgba[c] = 232;
  rgba[c + 1] = 230;
  rgba[c + 2] = 224;
  rgba[c + 3] = 255;

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0);
  assert.equal(rgba[8 * 4 + 3], 0);
  assert.ok(rgba[c + 3] > 0);
});

test('removeGreenStudioBackground strips burgundy, blush pink, and brown satin backdrops while preserving enclosed sunglasses', () => {
  const w = 7;
  const h = 7;
  const backdrops: Array<[number, number, number]> = [
    [106, 28, 38], // burgundy crimson satin
    [216, 180, 176], // blush rose satin
    [90, 52, 35], // rich espresso brown satin
  ];

  for (const [br, bg, bb] of backdrops) {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = br;
      rgba[i * 4 + 1] = bg;
      rgba[i * 4 + 2] = bb;
      rgba[i * 4 + 3] = 255;
    }

    // 3x3 metallic gold frame border around an interior dark smoke lens at (3,3)
    for (let y = 2; y <= 4; y++) {
      for (let x = 2; x <= 4; x++) {
        const o = (y * w + x) * 4;
        if (x === 3 && y === 3) {
          rgba[o] = 32;
          rgba[o + 1] = 28;
          rgba[o + 2] = 30;
        } else {
          rgba[o] = 212;
          rgba[o + 1] = 175;
          rgba[o + 2] = 98;
        }
      }
    }

    removeGreenStudioBackground(rgba, w, h);

    // Outer satin corner & edges are transparent
    assert.equal(rgba[3], 0);
    assert.equal(rgba[(6 * w + 6) * 4 + 3], 0);
    // Gold rim and interior dark lens stay opaque
    assert.ok(rgba[(2 * w + 2) * 4 + 3] > 0);
    assert.ok(rgba[(3 * w + 3) * 4 + 3] > 0);
  }
});

test('removeGreenStudioBackground protects dark eyewear frames on dark satin and guarantees non-empty cutout', () => {
  const w = 12;
  const h = 12;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 36;
    rgba[i * 4 + 1] = 35;
    rgba[i * 4 + 2] = 38;
    rgba[i * 4 + 3] = 255;
  }

  for (let y = 4; y <= 7; y++) {
    for (let x = 3; x <= 8; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 18;
      rgba[o + 1] = 18;
      rgba[o + 2] = 20;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  let opaque = 0;
  for (let i = 0; i < w * h; i++) {
    if (rgba[i * 4 + 3] > 0) opaque++;
  }
  assert.ok(opaque >= Math.floor(w * h * 0.055), `Expected non-empty cutout, got ${opaque} opaque px`);
  assert.equal(rgba[3], 0, 'Outer dark satin corner should still clear');
  assert.ok(rgba[(5 * w + 5) * 4 + 3] > 0, 'Center frame should stay opaque');
});

test('removeGreenStudioBackground clears dark emerald velvet creases while protecting charcoal frames', () => {
  const w = 10;
  const h = 10;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // Deep dark emerald velvet fold (low luminance, strong green ratio)
    rgba[i * 4] = 8;
    rgba[i * 4 + 1] = 34;
    rgba[i * 4 + 2] = 18;
    rgba[i * 4 + 3] = 255;
  }

  for (let y = 3; y <= 6; y++) {
    for (let x = 2; x <= 7; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 22;
      rgba[o + 1] = 21;
      rgba[o + 2] = 24;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Dark emerald velvet outer pixel should be transparent');
  assert.equal(rgba[(8 * w + 5) * 4 + 3], 0, 'Dark emerald crease below frame should be transparent');
  assert.ok(rgba[(4 * w + 4) * 4 + 3] > 0, 'Charcoal frame center should remain opaque');
});

test('removeGreenStudioBackground preserves clear optical glass and dark tinted lenses inside closed frames', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // Champagne silk backdrop
    rgba[i * 4] = 214;
    rgba[i * 4 + 1] = 204;
    rgba[i * 4 + 2] = 190;
    rgba[i * 4 + 3] = 255;
  }

  // Left loop: gold frame enclosing clear optical lens (shows soft silk/glass tone inside rim)
  for (let y = 6; y <= 17; y++) {
    for (let x = 3; x <= 11; x++) {
      const isBorder = x === 3 || x === 11 || y === 6 || y === 17;
      if (isBorder) {
        const o = (y * w + x) * 4;
        rgba[o] = 196;
        rgba[o + 1] = 158;
        rgba[o + 2] = 82;
      }
    }
  }

  // Right loop: gold frame enclosing dark smoke tinted sunglasses lens
  for (let y = 6; y <= 17; y++) {
    for (let x = 13; x <= 21; x++) {
      const isBorder = x === 13 || x === 21 || y === 6 || y === 17;
      const o = (y * w + x) * 4;
      if (isBorder) {
        rgba[o] = 196;
        rgba[o + 1] = 158;
        rgba[o + 2] = 82;
      } else {
        rgba[o] = 36;
        rgba[o + 1] = 28;
        rgba[o + 2] = 30;
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Outer champagne silk corner should clear');
  assert.ok(rgba[(11 * w + 7) * 4 + 3] > 0, 'Clear optical lens glass inside closed rim must remain opaque');
  assert.ok(rgba[(11 * w + 17) * 4 + 3] > 0, 'Dark tinted sunglasses lens should remain opaque');
});

test('removeGreenStudioBackground prunes detached small corner silk artifacts', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 92;
    rgba[i * 4 + 1] = 120;
    rgba[i * 4 + 2] = 90;
    rgba[i * 4 + 3] = 255;
  }

  // Main sunglasses frame in center
  for (let y = 8; y <= 15; y++) {
    for (let x = 6; x <= 18; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 34;
      rgba[o + 1] = 28;
      rgba[o + 2] = 26;
    }
  }

  // Tiny bright detached highlight speck in top-left corner
  for (let y = 1; y <= 2; y++) {
    for (let x = 1; x <= 2; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 235;
      rgba[o + 1] = 235;
      rgba[o + 2] = 230;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[(1 * w + 1) * 4 + 3], 0, 'Detached corner artifact should be pruned');
  assert.ok(rgba[(12 * w + 12) * 4 + 3] > 0, 'Main eyewear silhouette should stay opaque');
});

test('removeGreenStudioBackground keeps shaded white/ivory acetate rims on sage green cloth', () => {
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 112;
    rgba[i * 4 + 1] = 132;
    rgba[i * 4 + 2] = 108;
    rgba[i * 4 + 3] = 255;
  }

  // Shaded white acetate ring (low saturation, slight cool-sage reflection)
  for (let y = 5; y <= 10; y++) {
    for (let x = 4; x <= 11; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 182;
      rgba[o + 1] = 188;
      rgba[o + 2] = 180;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Sage cloth border should be transparent');
  assert.ok(rgba[(7 * w + 7) * 4 + 3] > 0, 'Shaded white acetate frame should remain opaque');
});

test('removeGreenStudioBackground sweeps smooth specular satin highlight waves on charcoal silk', () => {
  const w = 20;
  const h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Smooth luminance ramp across charcoal satin border (40) -> mid-fold highlight (145)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const distFromEdge = Math.min(x, y, w - 1 - x, h - 1 - y);
      const v = Math.min(145, 38 + distFromEdge * 12);
      const o = (y * w + x) * 4;
      rgba[o] = v;
      rgba[o + 1] = v;
      rgba[o + 2] = v + 2;
      rgba[o + 3] = 255;
    }
  }

  // Solid black cat-eye frame in center
  for (let y = 7; y <= 12; y++) {
    for (let x = 6; x <= 13; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 14;
      rgba[o + 1] = 14;
      rgba[o + 2] = 16;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[(4 * w + 10) * 4 + 3], 0, 'Smooth specular satin highlight around frame should clear');
  assert.ok(rgba[(9 * w + 9) * 4 + 3] > 0, 'Black cat-eye frame should stay opaque');
});

test('removeGreenStudioBackground preserves lower translucent gradient of rimless sunglasses lenses', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 198;
    rgba[i * 4 + 1] = 162;
    rgba[i * 4 + 2] = 132;
    rgba[i * 4 + 3] = 255;
  }

  // Rimless lens box (dark brown top fading smoothly to camel/tan bottom inside 1px bevel)
  for (let y = 5; y <= 18; y++) {
    for (let x = 6; x <= 17; x++) {
      const o = (y * w + x) * 4;
      const isBevel = x === 6 || x === 17 || y === 5 || y === 18;
      if (isBevel) {
        rgba[o] = 54;
        rgba[o + 1] = 36;
        rgba[o + 2] = 28;
      } else {
        const t = (y - 6) / 11;
        rgba[o] = Math.round(70 + t * 124);
        rgba[o + 1] = Math.round(42 + t * 116);
        rgba[o + 2] = Math.round(32 + t * 98);
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Camel silk border should clear');
  assert.ok(rgba[(8 * w + 11) * 4 + 3] > 0, 'Dark top of rimless lens should stay opaque');
  assert.ok(rgba[(16 * w + 11) * 4 + 3] > 0, 'Light gradient bottom of rimless lens should stay opaque');
});

test('removeGreenStudioBackground preserves dark glossy lenses reflecting green cloth on emerald velvet', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // Rich emerald studio velvet backdrop
    rgba[i * 4] = 24;
    rgba[i * 4 + 1] = 86;
    rgba[i * 4 + 2] = 48;
    rgba[i * 4 + 3] = 255;
  }

  // Gold wire rim (y=6..17, x=5..18) enclosing dark glossy sunglasses lenses reflecting dark green velvet
  for (let y = 6; y <= 17; y++) {
    for (let x = 5; x <= 18; x++) {
      const o = (y * w + x) * 4;
      const isRim = x === 5 || x === 18 || y === 6 || y === 17;
      if (isRim) {
        rgba[o] = 212;
        rgba[o + 1] = 178;
        rgba[o + 2] = 104;
      } else {
        // Dark smoke lens reflecting faint green velvet light (green > red/blue, low luma)
        rgba[o] = 18;
        rgba[o + 1] = 36;
        rgba[o + 2] = 22;
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Outer emerald velvet should clear');
  for (let y = 7; y <= 16; y++) {
    for (let x = 6; x <= 17; x++) {
      assert.ok(
        rgba[(y * w + x) * 4 + 3] > 0,
        `Dark lens pixel (${x},${y}) reflecting green must stay solid opaque`,
      );
    }
  }
});

test('removeGreenStudioBackground keeps blush-pink temples on warm champagne cream silk', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 212;
    rgba[i * 4 + 1] = 200;
    rgba[i * 4 + 2] = 184;
    rgba[i * 4 + 3] = 255;
  }

  // Blush-pink acetate temple bar inside frame
  for (let y = 9; y <= 13; y++) {
    for (let x = 5; x <= 18; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 212;
      rgba[o + 1] = 180;
      rgba[o + 2] = 166;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Champagne silk corner should clear');
  assert.ok(rgba[(11 * w + 11) * 4 + 3] > 0, 'Blush-pink temple should remain opaque');
});

test('removeGreenStudioBackground preserves pink mirror cat-eye lenses on blush-pink silk', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 210;
    rgba[i * 4 + 1] = 168;
    rgba[i * 4 + 2] = 166;
    rgba[i * 4 + 3] = 255;
  }

  // Thin dark/gold wire rim enclosing pink mirror gradient lens (blush reflection fading to rich rose)
  for (let y = 5; y <= 18; y++) {
    for (let x = 5; x <= 18; x++) {
      const o = (y * w + x) * 4;
      const isRim = x === 5 || x === 18 || y === 5 || y === 18;
      if (isRim) {
        rgba[o] = 228;
        rgba[o + 1] = 198;
        rgba[o + 2] = 148;
      } else {
        const t = (y - 6) / 11;
        rgba[o] = Math.round(210 - t * 25);
        rgba[o + 1] = Math.round(166 - t * 56);
        rgba[o + 2] = Math.round(168 - t * 26);
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Outer blush-pink silk should clear');
  assert.ok(rgba[(8 * w + 11) * 4 + 3] > 0, 'Upper pink mirror reflection should stay opaque');
  assert.ok(rgba[(15 * w + 11) * 4 + 3] > 0, 'Lower rose mirror tint should stay opaque');
});

test('removeGreenStudioBackground preserves warm olive-brown rimless lenses on cool emerald velvet', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // Cool emerald velvet backdrop (g >> r, r ≈ b)
    rgba[i * 4] = 45;
    rgba[i * 4 + 1] = 72;
    rgba[i * 4 + 2] = 48;
    rgba[i * 4 + 3] = 255;
  }

  // Rimless warm olive-brown lens (r=46, g=54, b=28 -> r > b + 14)
  for (let y = 6; y <= 17; y++) {
    for (let x = 6; x <= 17; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 46;
      rgba[o + 1] = 54;
      rgba[o + 2] = 28;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Cool emerald velvet should clear');
  assert.ok(rgba[(11 * w + 11) * 4 + 3] > 0, 'Warm brown rimless lens should remain solid opaque');
});

test('removeGreenStudioBackground preserves black cat-eye frames and dark smoke lenses on charcoal satin', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const distFromEdge = Math.min(x, y, w - 1 - x, h - 1 - y);
      const v = Math.min(95, 42 + distFromEdge * 5);
      const o = (y * w + x) * 4;
      rgba[o] = v;
      rgba[o + 1] = v;
      rgba[o + 2] = v + 1;
      rgba[o + 3] = 255;
    }
  }

  // Dark cat-eye acetate rim (luma ~ 14) with dark charcoal lens (luma ~ 28)
  for (let y = 6; y <= 17; y++) {
    for (let x = 5; x <= 18; x++) {
      const o = (y * w + x) * 4;
      const isRim = x === 5 || x === 18 || y === 6 || y === 17;
      if (isRim) {
        rgba[o] = 14;
        rgba[o + 1] = 14;
        rgba[o + 2] = 15;
      } else {
        rgba[o] = 28;
        rgba[o + 1] = 27;
        rgba[o + 2] = 30;
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Charcoal satin corner should clear');
  assert.ok(rgba[(6 * w + 11) * 4 + 3] > 0, 'Black acetate rim must stay opaque');
  assert.ok(rgba[(11 * w + 11) * 4 + 3] > 0, 'Dark smoke cat-eye lens must stay solid opaque');
});

test('removeGreenStudioBackground preserves neutral grey upper lens reflections fading into black glass on olive velvet', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      // Mixed olive velvet + neutral dark shadow crease swatches on border (palette contains dark neutral shadows)
      if (y < 2 && x < 6) {
        rgba[o] = 16;
        rgba[o + 1] = 18;
        rgba[o + 2] = 15;
      } else {
        rgba[o] = 86;
        rgba[o + 1] = 104;
        rgba[o + 2] = 68;
      }
      rgba[o + 3] = 255;
    }
  }

  // Thin 1px matte-black wire rim enclosing neutral grey/silver upper lens reflection fading to black glass
  for (let y = 5; y <= 18; y++) {
    for (let x = 5; x <= 18; x++) {
      const o = (y * w + x) * 4;
      const isRim = x === 5 || x === 18 || y === 5 || y === 18;
      if (isRim) {
        rgba[o] = 18;
        rgba[o + 1] = 18;
        rgba[o + 2] = 18;
      } else if (y <= 10) {
        const t = (y - 6) / 5;
        const v = Math.round(138 - t * 90);
        rgba[o] = v;
        rgba[o + 1] = v + 1;
        rgba[o + 2] = v + 2;
      } else {
        rgba[o] = 12;
        rgba[o + 1] = 12;
        rgba[o + 2] = 10;
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[(4 * w + 10) * 4 + 3], 0, 'Outer olive velvet should clear');
  assert.ok(rgba[(7 * w + 11) * 4 + 3] > 0, 'Upper neutral grey reflection inside matte black lens must stay solid');
  assert.ok(rgba[(14 * w + 11) * 4 + 3] > 0, 'Lower black glass must stay solid');
});

test('removeGreenStudioBackground clears warm olive-linen foreground folds while keeping translucent brown lenses inside rims', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      // Lit warm olive-linen fold in bottom foreground connected smoothly from outer border
      if (y >= 18) {
        rgba[o] = 164;
        rgba[o + 1] = 166;
        rgba[o + 2] = 130;
      } else {
        rgba[o] = 82;
        rgba[o + 1] = 92;
        rgba[o + 2] = 52;
      }
      rgba[o + 3] = 255;
    }
  }

  // Tortoise frame enclosing warm tinted lens (never punched out)
  for (let y = 6; y <= 16; y++) {
    for (let x = 6; x <= 17; x++) {
      const isRing = x === 6 || x === 17 || y === 6 || y === 16;
      const o = (y * w + x) * 4;
      if (isRing) {
        rgba[o] = 58;
        rgba[o + 1] = 30;
        rgba[o + 2] = 18;
      } else {
        rgba[o] = 74;
        rgba[o + 1] = 68;
        rgba[o + 2] = 44;
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[(20 * w + 11) * 4 + 3], 0, 'Warm lit olive linen foreground fold should clear');
  assert.ok(rgba[(11 * w + 11) * 4 + 3] > 0, 'Lens content inside frame must stay 100% opaque');
  assert.ok(rgba[(6 * w + 11) * 4 + 3] > 0, 'Tortoise frame rim should stay opaque');
});

test('removeGreenStudioBackground protects translucent blush-pink acetate frames on blush rose satin', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // Light dusty blush-pink satin (avgL ~ 180, avgWarmSpread ~ 36)
    rgba[i * 4] = 202;
    rgba[i * 4 + 1] = 172;
    rgba[i * 4 + 2] = 166;
    rgba[i * 4 + 3] = 255;
  }

  // Translucent dusty rose acetate frame (slightly darker warm rose)
  for (let y = 7; y <= 16; y++) {
    for (let x = 6; x <= 17; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 148;
      rgba[o + 1] = 104;
      rgba[o + 2] = 100;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Blush rose satin border should clear');
  assert.ok(rgba[(11 * w + 11) * 4 + 3] > 0, 'Translucent blush-pink frame must remain opaque');
});

test('removeGreenStudioBackground preserves glossy brow bevel highlights on dark cat-eye frames over charcoal satin', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 52;
    rgba[i * 4 + 1] = 52;
    rgba[i * 4 + 2] = 54;
    rgba[i * 4 + 3] = 255;
  }

  // Top glossy brow highlight stripe (luma ~ 88) directly bordering black acetate frame & smoke lens
  for (let y = 6; y <= 16; y++) {
    for (let x = 5; x <= 18; x++) {
      const o = (y * w + x) * 4;
      if (y === 6 || y === 7) {
        rgba[o] = 88;
        rgba[o + 1] = 87;
        rgba[o + 2] = 84;
      } else {
        rgba[o] = 14;
        rgba[o + 1] = 14;
        rgba[o + 2] = 16;
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Charcoal satin corner should clear');
  assert.ok(rgba[(6 * w + 11) * 4 + 3] > 0, 'Top glossy brow specular bevel must stay opaque');
  assert.ok(rgba[(11 * w + 11) * 4 + 3] > 0, 'Dark cat-eye lens must stay opaque');
});

test('removeGreenStudioBackground sweeps mixed blush-pink and sage-green backdrop corners cleanly', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // 65% blush-pink satin border with a 29% sage-green cloth drape in bottom-left
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (x < 9 && y > 8) {
        rgba[o] = 112;
        rgba[o + 1] = 128;
        rgba[o + 2] = 104;
      } else {
        rgba[o] = 178;
        rgba[o + 1] = 136;
        rgba[o + 2] = 116;
      }
      rgba[o + 3] = 255;
    }
  }

  // Rimless frame with dark brown top tint in center
  for (let y = 8; y <= 15; y++) {
    for (let x = 10; x <= 18; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 48;
      rgba[o + 1] = 30;
      rgba[o + 2] = 26;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Blush-pink satin corner should clear');
  assert.equal(rgba[(18 * w + 2) * 4 + 3], 0, 'Mixed sage-green corner drape should also clear');
  assert.ok(rgba[(11 * w + 14) * 4 + 3] > 0, 'Dark tinted rimless lens must remain opaque');
});

test('removeGreenStudioBackground never leaks across thin black rims into glossy dark lenses and clears outer sage linen', () => {
  const w = 28;
  const h = 28;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      // Outer olive linen including bright warm highlight folds on bottom
      if (y >= 22) {
        rgba[o] = 164;
        rgba[o + 1] = 166;
        rgba[o + 2] = 130;
      } else {
        rgba[o] = 88;
        rgba[o + 1] = 99;
        rgba[o + 2] = 80;
      }
      rgba[o + 3] = 255;
    }
  }

  // Thin 1px matte-black wire rim enclosing translucent green-tinted smoke glass & neutral grey sheen
  for (let y = 5; y <= 18; y++) {
    for (let x = 6; x <= 21; x++) {
      const o = (y * w + x) * 4;
      const isRim = y === 5 || y === 18 || x === 6 || x === 21;
      if (isRim) {
        rgba[o] = 16;
        rgba[o + 1] = 17;
        rgba[o + 2] = 15;
      } else if (y <= 9) {
        rgba[o] = 82;
        rgba[o + 1] = 86;
        rgba[o + 2] = 78;
      } else if (y <= 14) {
        rgba[o] = 24;
        rgba[o + 1] = 41;
        rgba[o + 2] = 29;
      } else {
        rgba[o] = 2;
        rgba[o + 1] = 2;
        rgba[o + 2] = 2;
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Outer sage cloth should clear');
  assert.equal(rgba[(24 * w + 14) * 4 + 3], 0, 'Bottom warm linen fold should clear');
  assert.ok(rgba[(7 * w + 13) * 4 + 3] > 0, 'Neutral grey upper lens reflection must stay opaque');
  assert.ok(rgba[(11 * w + 13) * 4 + 3] > 0, 'Semi-transparent emerald-tinted dark smoke lens must stay opaque');
  assert.ok(rgba[(16 * w + 13) * 4 + 3] > 0, 'Pure black lower lens must stay opaque');
});

test('removeGreenStudioBackground sweeps charcoal satin troughs around obsidian cat-eye frames without leaving bands', () => {
  const w = 28;
  const h = 28;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      // Alternating wavy horizontal charcoal troughs (luma 24) and lit satin ridges (luma 96)
      const v = y % 6 < 2 ? 24 : y % 6 < 4 ? 54 : 84;
      rgba[o] = v;
      rgba[o + 1] = v;
      rgba[o + 2] = v + 1;
      rgba[o + 3] = 255;
    }
  }

  // Obsidian black cat-eye frame (luma 10) + smoke lens (luma 14) + top glossy bevel (luma 92)
  for (let y = 8; y <= 19; y++) {
    for (let x = 7; x <= 20; x++) {
      const o = (y * w + x) * 4;
      if (y === 8) {
        rgba[o] = 92;
        rgba[o + 1] = 91;
        rgba[o + 2] = 89;
      } else {
        rgba[o] = 10;
        rgba[o + 1] = 10;
        rgba[o + 2] = 12;
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[(1 * w + 14) * 4 + 3], 0, 'Charcoal satin trough row must clear cleanly');
  assert.equal(rgba[(25 * w + 14) * 4 + 3], 0, 'Lower charcoal satin wave must clear cleanly');
  assert.ok(rgba[(8 * w + 14) * 4 + 3] > 0, 'Glossy bevel highlight on cat-eye brow must stay opaque');
  assert.ok(rgba[(14 * w + 14) * 4 + 3] > 0, 'Obsidian frame & smoke lens center must stay opaque');
});

test('removeGreenStudioBackground clears deep olive velvet shadow creases while protecting matte-black wire rims and black lenses', () => {
  const w = 28;
  const h = 28;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (y >= 20 && y <= 22) {
        // Deep olive-moss velvet shadow crease in foreground
        rgba[o] = 22;
        rgba[o + 1] = 27;
        rgba[o + 2] = 12;
      } else {
        // Coarse olive-sage linen foreground/background
        const weave = (x + y) % 2 === 0 ? 10 : -8;
        rgba[o] = 86 + weave;
        rgba[o + 1] = 98 + weave;
        rgba[o + 2] = 60 + weave;
      }
      rgba[o + 3] = 255;
    }
  }

  // Round matte-black wire rim [16,17,15] enclosing pitch-black lower lens [12,13,12]
  for (let y = 6; y <= 17; y++) {
    for (let x = 7; x <= 20; x++) {
      const o = (y * w + x) * 4;
      const isRim = y === 6 || y === 17 || x === 7 || x === 20;
      if (isRim) {
        rgba[o] = 16;
        rgba[o + 1] = 17;
        rgba[o + 2] = 15;
      } else {
        rgba[o] = 12;
        rgba[o + 1] = 13;
        rgba[o + 2] = 12;
      }
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[(21 * w + 14) * 4 + 3], 0, 'Deep olive-moss shadow crease should clear');
  assert.equal(rgba[(24 * w + 14) * 4 + 3], 0, 'Textured outer olive linen weave should clear');
  assert.ok(rgba[(17 * w + 14) * 4 + 3] > 0, 'Bottom 1px matte-black wire rim must stay opaque');
  assert.ok(rgba[(14 * w + 14) * 4 + 3] > 0, 'Lower pitch-black lens interior must stay 100% opaque');
});

test('removeGreenStudioBackground preserves pre-transparent PNG/WebP cutouts and zeroes RGB on transparent pixels', () => {
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // Transparent border carrying dirty magenta RGB under alpha=0
    rgba[i * 4] = 255;
    rgba[i * 4 + 1] = 0;
    rgba[i * 4 + 2] = 255;
    rgba[i * 4 + 3] = 0;
  }

  // Obsidian frame & dark lens at center
  for (let y = 5; y <= 10; y++) {
    for (let x = 4; x <= 11; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 16;
      rgba[o + 1] = 16;
      rgba[o + 2] = 18;
      rgba[o + 3] = 255;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[0], 0, 'Dirty RGB under alpha=0 should be zeroed');
  assert.equal(rgba[3], 0, 'Transparent corner should stay transparent');
  assert.equal(rgba[(7 * w + 7) * 4 + 3], 255, 'Dark opaque frame pixel in transparent PNG must remain opaque');
});

test('removeGreenStudioBackground strips light-grey and pure-white studio backdrops while keeping white temples and lenses', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      // Soft neutral light-grey studio sweep (luma ~ 196..206)
      const v = 196 + Math.round((y / h) * 10);
      rgba[o] = v;
      rgba[o + 1] = v;
      rgba[o + 2] = v + 1;
      rgba[o + 3] = 255;
    }
  }

  // Bright white plastic left temple (luma ~ 248) + rose visor lens in center
  for (let y = 8; y <= 13; y++) {
    for (let x = 4; x <= 9; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 248;
      rgba[o + 1] = 248;
      rgba[o + 2] = 250;
    }
    for (let x = 10; x <= 19; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 212;
      rgba[o + 1] = 148;
      rgba[o + 2] = 160;
    }
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Light-grey studio backdrop corner should clear');
  assert.ok(rgba[(10 * w + 6) * 4 + 3] > 0, 'Bright white temple on grey studio paper must stay opaque');
  assert.ok(rgba[(10 * w + 14) * 4 + 3] > 0, 'Rose visor lens must stay opaque');
});

test('removeGreenStudioBackground protects brushed matte-silver temples and bokeh tips on vignetted white studio sweep', () => {
  const w = 32;
  const h = 32;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      // Outer corner vignette down to 213 smoothly transitioning to 240 white studio sweep around glasses
      const cornerDist = Math.min(Math.hypot(x, y), Math.hypot(w - 1 - x, y), Math.hypot(x, h - 1 - y), Math.hypot(w - 1 - x, h - 1 - y));
      const v = Math.min(240, 213 + Math.round(cornerDist * 3.5));
      rgba[o] = v;
      rgba[o + 1] = v;
      rgba[o + 2] = v + 1;
      rgba[o + 3] = 255;
    }
  }

  // Gold mirror shield (x=6..15) + brushed matte-silver temple (x=16..24, luma 183..205) + soft bokeh tip (216)
  for (let y = 12; y <= 19; y++) {
    for (let x = 6; x <= 15; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 192;
      rgba[o + 1] = 175;
      rgba[o + 2] = 148;
    }
  }
  for (let y = 13; y <= 17; y++) {
    for (let x = 16; x <= 23; x++) {
      const o = (y * w + x) * 4;
      const v = y === 13 ? 177 : 192;
      rgba[o] = v;
      rgba[o + 1] = v;
      rgba[o + 2] = v;
    }
    // Blurry bokeh silver tip (gradual outer transition)
    const tipO = (y * w + 24) * 4;
    rgba[tipO] = 216;
    rgba[tipO + 1] = 216;
    rgba[tipO + 2] = 217;
  }

  removeGreenStudioBackground(rgba, w, h);

  assert.equal(rgba[3], 0, 'Vignetted studio corner (luma 213) should clear cleanly');
  assert.equal(rgba[(6 * w + 16) * 4 + 3], 0, 'Central white studio sweep (luma 240) should clear');
  assert.ok(rgba[(15 * w + 20) * 4 + 3] > 0, 'Brushed matte-silver temple body (luma 192) must remain opaque');
  assert.ok(rgba[(15 * w + 24) * 4 + 3] > 0, 'Bokeh matte-silver tip (luma 216) must remain opaque');
  assert.ok(rgba[(15 * w + 10) * 4 + 3] > 0, 'Gold mirror shield must remain opaque');
});




