import * as THREE from 'three';

interface BackdropSample {
  r: number;
  g: number;
  b: number;
  cr: number;
  cg: number;
  cb: number;
  luma: number;
}

interface BackdropStats {
  palette: BackdropSample[];
  hasTransparentBackdrop: boolean;
  hasGreenBackdrop: boolean;
  isDarkNeutralBorder: boolean;
  isLightNeutralBorder: boolean;
  avgLuma: number;
  avgWarmSpread: number;
  minLuma: number;
  maxLuma: number;
  medianCr: number;
  medianCg: number;
  medianCb: number;
}

function chromaOf(r: number, g: number, b: number): [number, number, number, number] {
  const sum = r + g + b + 18;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return [r / sum, g / sum, b / sum, luma];
}

function analyzeBorderBackdrop(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): BackdropStats {
  const palette: BackdropSample[] = [];
  const stepX = Math.max(1, Math.floor(width / 28));
  const stepY = Math.max(1, Math.floor(height / 20));
  const ring = Math.min(
    Math.max(1, Math.floor(Math.min(width, height) * 0.04)),
    Math.max(1, Math.floor(Math.min(width, height) / 4)),
  );

  let sumLuma = 0;
  let sumSat = 0;
  let sumWarm = 0;
  let sumCr = 0;
  let sumCg = 0;
  let sumCb = 0;
  let count = 0;
  let transparentCount = 0;
  let totalSamples = 0;
  let minLuma = 255;
  let maxLuma = 0;

  let greenSamples = 0;
  let pinkSamples = 0;

  const tryAdd = (x: number, y: number) => {
    const o = (y * width + x) * 4;
    totalSamples++;
    if (data[o + 3] < 200) {
      transparentCount++;
      return;
    }
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const [cr, cg, cb, luma] = chromaOf(r, g, b);
    const sat = Math.max(r, g, b) - Math.min(r, g, b);

    sumLuma += luma;
    sumSat += sat;
    sumWarm += r - b;
    sumCr += cr;
    sumCg += cg;
    sumCb += cb;
    count++;
    if (g > r + 2 && g > b + 2 && sat >= 10) greenSamples++;
    if (r > g + 12 && r > b + 12) pinkSamples++;
    if (luma < minLuma) minLuma = luma;
    if (luma > maxLuma) maxLuma = luma;

    for (const s of palette) {
      const dChroma = Math.hypot(cr - s.cr, cg - s.cg, cb - s.cb);
      const dLuma = Math.abs(luma - s.luma);
      if (dChroma < 0.02 && dLuma < 18) return;
    }
    if (palette.length < 40) {
      palette.push({ r, g, b, cr, cg, cb, luma });
    }
  };

  for (let d = 0; d < ring; d += Math.max(1, Math.floor(ring / 3))) {
    for (let x = 0; x < width; x += stepX) {
      tryAdd(x, d);
      tryAdd(x, height - 1 - d);
    }
    for (let y = d; y < height - d; y += stepY) {
      tryAdd(d, y);
      tryAdd(width - 1 - d, y);
    }
  }

  let greenSwatchCount = 0;
  for (const s of palette) {
    const sat = Math.max(s.r, s.g, s.b) - Math.min(s.r, s.g, s.b);
    if (s.g > s.r + 2 && s.g > s.b + 2 && sat >= 10) {
      greenSwatchCount++;
    }
  }

  const hasTransparentBackdrop = totalSamples > 0 && transparentCount >= totalSamples * 0.25;
  const avgLuma = count > 0 ? sumLuma / count : 120;
  const avgSat = count > 0 ? sumSat / count : 20;
  const avgWarmSpread = count > 0 ? sumWarm / count : 0;
  const hasGreenBackdrop =
    !hasTransparentBackdrop &&
    greenSwatchCount > 0 &&
    greenSwatchCount >= palette.length * 0.35 &&
    (greenSamples >= count * 0.45 || (pinkSamples === 0 && greenSamples >= count * 0.25));
  const isDarkNeutralBorder = !hasTransparentBackdrop && !hasGreenBackdrop && avgLuma < 75 && avgSat < 18;
  const isLightNeutralBorder = !hasTransparentBackdrop && !hasGreenBackdrop && avgLuma > 165 && avgSat < 32;

  return {
    palette,
    hasTransparentBackdrop,
    hasGreenBackdrop,
    isDarkNeutralBorder,
    isLightNeutralBorder,
    avgLuma,
    avgWarmSpread,
    minLuma: count > 0 ? minLuma : 0,
    maxLuma: count > 0 ? maxLuma : 255,
    medianCr: count > 0 ? sumCr / count : 0.33,
    medianCg: count > 0 ? sumCg / count : 0.33,
    medianCb: count > 0 ? sumCb / count : 0.33,
  };
}

function computeEdgeMap(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  const edge = new Float32Array(width * height);
  if (width < 3 || height < 3) return edge;

  for (let y = 1; y < height - 1; y++) {
    const rowOff = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = rowOff + x;
      const c = idx * 4;
      const l = (idx - 1) * 4;
      const r = (idx + 1) * 4;
      const u = (idx - width) * 4;
      const d = (idx + width) * 4;

      // Directional max gradient catches 1px thin metallic/rimless outlines that central differences miss
      const dxL =
        Math.abs(data[c] - data[l]) +
        Math.abs(data[c + 1] - data[l + 1]) +
        Math.abs(data[c + 2] - data[l + 2]);
      const dxR =
        Math.abs(data[r] - data[c]) +
        Math.abs(data[r + 1] - data[c + 1]) +
        Math.abs(data[r + 2] - data[c + 2]);
      const dyU =
        Math.abs(data[c] - data[u]) +
        Math.abs(data[c + 1] - data[u + 1]) +
        Math.abs(data[c + 2] - data[u + 2]);
      const dyD =
        Math.abs(data[d] - data[c]) +
        Math.abs(data[d + 1] - data[c + 1]) +
        Math.abs(data[d + 2] - data[c + 2]);

      edge[idx] = Math.hypot(Math.max(dxL, dxR), Math.max(dyU, dyD)) * 0.35;
    }
  }
  return edge;
}

/**
 * Edge-guided adaptive studio-fabric matting for eyewear photographs on any silk/velvet
 * backdrop (emerald/sage green, burgundy, blush rose, champagne cream, bronze/brown, or black satin).
 * Combines perimeter fabric manifold modeling, velvet-fold green sweep, smooth satin highlight tracking,
 * rimless gradient-lens protection, interior trapped-pocket cleanup, and edge color decontamination.
 */
export function removeGreenStudioBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): void {
  const total = width * height;
  if (total === 0) return;

  const stats = analyzeBorderBackdrop(data, width, height);
  if (stats.hasTransparentBackdrop) {
    // Already-cut PNG/WebP: preserve existing transparency and scrub RGB on transparent pixels to prevent fringe bleeding
    for (let idx = 0; idx < total; idx++) {
      const o = idx * 4;
      if (data[o + 3] <= 4) {
        data[o] = 0;
        data[o + 1] = 0;
        data[o + 2] = 0;
        data[o + 3] = 0;
      }
    }
    return;
  }

  const isBgMask = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const edgeMag = computeEdgeMap(data, width, height);

  const {
    palette,
    hasGreenBackdrop,
    isDarkNeutralBorder,
    isLightNeutralBorder,
    avgLuma,
    avgWarmSpread,
    minLuma,
    maxLuma,
    medianCr,
    medianCg,
    medianCb,
  } = stats;

  const isRoseSatinBorder = !hasGreenBackdrop && avgWarmSpread >= 24 && avgLuma >= 120;

  const darkRimHighlightGuard =
    isDarkNeutralBorder && total > 256 ? new Uint8Array(total) : null;
  if (darkRimHighlightGuard) {
    const coreDark = new Uint8Array(total);
    for (let idx = 0; idx < total; idx++) {
      const o = idx * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luma < 20 || (r - b >= 10 && luma < 45)) {
        coreDark[idx] = 1;
      }
    }
    const highlightMinLuma = avgLuma + 8;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const o = idx * 4;
        const luma = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
        if (luma <= highlightMinLuma) continue;
        let nearDarkCore = false;
        for (let dy = -2; dy <= 2 && !nearDarkCore; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx >= 0 && nx < width && coreDark[ny * width + nx]) {
              nearDarkCore = true;
              break;
            }
          }
        }
        if (nearDarkCore) {
          darkRimHighlightGuard[idx] = 1;
        }
      }
    }
  }

  const isPureGreenFabric = (r: number, g: number, b: number, strict = false): boolean => {
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    const sat = maxC - minC;
    const greenExcess = g - Math.max(r, b);
    const greenRel = greenExcess / (g + 12);
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;

    // Protect white / ivory / neutral grey acetate reflecting faint green ambient light
    if (sat < (strict ? 15 : 13)) return false;
    if (minC >= 202 && greenExcess <= 6) return false;
    if (g - r < (strict ? 4 : 3)) return false;
    // Protect warm brown / amber / olive-brown sunglasses lenses on cool emerald/sage cloth
    if (avgWarmSpread <= 12 && r - b > 13 && g - r < r - b) return false;
    // Protect very dark glossy sunglasses lenses reflecting faint emerald cloth,
    // while still catching unmistakable deep olive-moss velvet shadow folds
    if (luma < 18) return false;
    if (luma >= 18 && g - r >= 4 && g - b >= 11 && Math.min(r, g) - b >= 8) {
      return true;
    }
    if (luma < 30 && greenExcess < 12) return false;

    if (g >= r - 2 && Math.min(r, g) - b >= 18 && g - b >= 18 && luma >= 68) {
      return true;
    }

    if (avgWarmSpread > 12 && g - r >= (strict ? 4 : 3) && g - b >= (strict ? 14 : 11) && luma >= 34) {
      return true;
    }

    return greenExcess >= (strict ? 9 : 8) && greenRel >= (strict ? 0.15 : 0.13);
  };

  const matchesBackdropPalette = (
    r: number,
    g: number,
    b: number,
    allowSmoothWave = false,
  ): boolean => {
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    const sat = maxC - minC;
    const greenExcess = g - Math.max(r, b);

    // Protect bright white / ivory acetate unless the border itself is bright neutral silk
    if (minC >= 204 && greenExcess <= 4 && avgLuma < 185) return false;

    const [cr, cg, cb, luma] = chromaOf(r, g, b);

    // Protect obsidian dark frames & colored tortoise frames on charcoal satin while clearing satin troughs
    const darkFrameFloor = Math.min(22, Math.max(15, minLuma - 2));
    if (isDarkNeutralBorder && (luma < darkFrameFloor || sat > 12)) {
      return false;
    }

    if (hasGreenBackdrop) {
      if (isPureGreenFabric(r, g, b, false)) {
        return true;
      }
      // Block dark neutral black rims & dark lenses from matching dark green border palette noise
      if (luma < 36 && (sat < 9 || g - b < 6 || g - r < 2)) return false;
      // On green backdrops in Step 1, allow dark green velvet shadow creases (g > r && g >= b)
      // while blocking neutral grey/cool specular lens reflections and pure black frames.
      if (r > g + 1 || b > g + 1) return false;
      if (luma >= 34 && sat < 11) return false;
      if (luma < 36 && !(g > r && g >= b)) return false;
    }

    // Smooth satin highlight waves share backdrop hue/chroma even at brighter specular luminance
    if (allowSmoothWave) {
      if (isDarkNeutralBorder) {
        const maxWaveLuma = Math.max(maxLuma + 14, 154);
        if (sat <= 11 && luma >= darkFrameFloor && luma <= maxWaveLuma) {
          return true;
        }
      } else if (hasGreenBackdrop) {
        const dMedianChroma = Math.hypot(cr - medianCr, cg - medianCg, cb - medianCb);
        if (dMedianChroma <= 0.038 && g >= r + 1 && g > b + 2 && luma >= Math.max(24, minLuma - 12)) {
          return true;
        }
      } else if (isLightNeutralBorder) {
        const dMedianChroma = Math.hypot(cr - medianCr, cg - medianCg, cb - medianCb);
        const maxWaveLuma = Math.min(255, maxLuma + 14);
        const minWaveLuma =
          avgLuma >= 224
            ? Math.max(216, avgLuma - 18, minLuma - 6)
            : minLuma - 10;
        if (dMedianChroma <= 0.024 && luma >= minWaveLuma && luma <= maxWaveLuma) {
          return true;
        }
      } else {
        const dMedianChroma = Math.hypot(cr - medianCr, cg - medianCg, cb - medianCb);
        const maxWaveChroma = isRoseSatinBorder ? 0.034 : 0.044;
        const minWaveLuma = isRoseSatinBorder ? minLuma - 18 : minLuma - 12;
        if (dMedianChroma <= maxWaveChroma && luma >= minWaveLuma) {
          return true;
        }
      }
    }

    // Protect matte silver, champagne steel, and light-grey metallic arms on white/off-white seamless paper
    if (isLightNeutralBorder && avgLuma >= 224 && luma < Math.max(212, avgLuma - 22)) {
      return false;
    }

    const maxChromaDist = isDarkNeutralBorder
      ? 0.026
      : isLightNeutralBorder
        ? 0.025
        : isRoseSatinBorder
          ? 0.034
          : 0.052;
    const maxRgbDist = isDarkNeutralBorder
      ? 22
      : isLightNeutralBorder
        ? avgLuma >= 224
          ? 12
          : 20
        : isRoseSatinBorder
          ? 28
          : 40;
    const maxLumaDist = isDarkNeutralBorder
      ? 24
      : isLightNeutralBorder
        ? avgLuma >= 224
          ? 14
          : 30
        : isRoseSatinBorder
          ? 38
          : 52;

    for (const s of palette) {
      const dChroma = Math.hypot(cr - s.cr, cg - s.cg, cb - s.cb);
      if (dChroma > maxChromaDist) continue;
      const dRgb = Math.hypot(r - s.r, g - s.g, b - s.b);
      const dLuma = Math.abs(luma - s.luma);
      if (dRgb <= maxRgbDist || (dChroma <= maxChromaDist * 0.56 && dLuma <= maxLumaDist)) {
        return true;
      }
    }

    return false;
  };

  const maxStepThreshold = isDarkNeutralBorder
    ? 16
    : isLightNeutralBorder
      ? avgLuma >= 224
        ? 10
        : 18
      : 22;
  const edgeBarrier = isDarkNeutralBorder
    ? 18
    : isLightNeutralBorder
      ? avgLuma >= 224
        ? 12
        : 17
      : isRoseSatinBorder
        ? 20
        : 22;
  const maxWaveStep = isDarkNeutralBorder
    ? 16
    : isLightNeutralBorder
      ? avgLuma >= 224
        ? 6
        : 9
      : 13;

  const canStepAcross = (fromIdx: number, toIdx: number): boolean => {
    if (darkRimHighlightGuard && darkRimHighlightGuard[toIdx]) {
      return false;
    }

    const fo = fromIdx * 4;
    const to = toIdx * 4;
    const tr = data[to];
    const tg = data[to + 1];
    const tb = data[to + 2];

    const grad = edgeMag[toIdx];
    const dr = Math.abs(data[fo] - tr);
    const dg = Math.abs(data[fo + 1] - tg);
    const db = Math.abs(data[fo + 2] - tb);
    const stepDiff = Math.max(dr, dg, db);

    // On green velvet/linen, sweep smooth & coarse linen folds while respecting frame & lens rims
    if (hasGreenBackdrop && isPureGreenFabric(tr, tg, tb, false)) {
      const fromIsGreen = isPureGreenFabric(data[fo], data[fo + 1], data[fo + 2], false);
      if (
        fromIsGreen &&
        isPureGreenFabric(tr, tg, tb, true) &&
        grad < 32 &&
        stepDiff <= 28
      ) {
        const [fcr, fcg, fcb] = chromaOf(data[fo], data[fo + 1], data[fo + 2]);
        const [tcr, tcg, tcb] = chromaOf(tr, tg, tb);
        if (Math.hypot(fcr - tcr, fcg - tcg, fcb - tcb) < 0.036) {
          return true;
        }
      }
      if (grad >= 24 && stepDiff > 12) return false;
      return (
        (stepDiff <= 12 && fromIsGreen) ||
        (grad < 24 && stepDiff <= 26) ||
        (grad < 16 && fromIsGreen)
      );
    }

    if (isLightNeutralBorder && avgLuma >= 224) {
      const fromLuma = 0.299 * data[fo] + 0.587 * data[fo + 1] + 0.114 * data[fo + 2];
      const toLuma = 0.299 * tr + 0.587 * tg + 0.114 * tb;
      const neutralSilverFloor = Math.max(222, avgLuma - 12);
      if (toLuma < neutralSilverFloor) {
        if (fromLuma >= avgLuma - 8) return false;
        if (fromLuma > toLuma + 2 || grad >= 8 || stepDiff > 3) return false;
      }
    }

    if (
      (isDarkNeutralBorder || isLightNeutralBorder) &&
      stepDiff > 10 &&
      grad >= edgeBarrier * (isDarkNeutralBorder ? 1.45 : 1.55)
    ) {
      return false;
    }

    if (grad >= edgeBarrier && stepDiff > (isLightNeutralBorder && avgLuma >= 224 ? 6 : 10)) {
      return false;
    }

    const isSmooth = grad < edgeBarrier && stepDiff <= maxWaveStep;
    if (!matchesBackdropPalette(tr, tg, tb, isSmooth)) return false;

    if (stepDiff <= maxStepThreshold) return true;

    const [fcr, fcg, fcb] = chromaOf(data[fo], data[fo + 1], data[fo + 2]);
    const [tcr, tcg, tcb] = chromaOf(tr, tg, tb);
    return Math.hypot(fcr - tcr, fcg - tcg, fcb - tcb) < 0.02 && stepDiff <= 34 && grad < edgeBarrier;
  };

  // 1. BFS flood-fill from all 4 outer perimeter edges (never erases inside closed lens rims)
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const pushSeed = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    const o = idx * 4;
    if (matchesBackdropPalette(data[o], data[o + 1], data[o + 2], false)) {
      visited[idx] = 1;
      isBgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    pushSeed(x, 0);
    pushSeed(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    pushSeed(0, y);
    pushSeed(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) {
      const n = idx - 1;
      if (!visited[n] && canStepAcross(idx, n)) {
        visited[n] = 1;
        isBgMask[n] = 1;
        queue[tail++] = n;
      }
    }
    if (x + 1 < width) {
      const n = idx + 1;
      if (!visited[n] && canStepAcross(idx, n)) {
        visited[n] = 1;
        isBgMask[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y > 0) {
      const n = idx - width;
      if (!visited[n] && canStepAcross(idx, n)) {
        visited[n] = 1;
        isBgMask[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y + 1 < height) {
      const n = idx + width;
      if (!visited[n] && canStepAcross(idx, n)) {
        visited[n] = 1;
        isBgMask[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  const compPixels = new Int32Array(total);

  // 3. Prune detached small background specular highlights / corner cloth artifacts
  if (total >= 64) {
    const fgVisited = new Uint8Array(total);
    interface FgComp {
      start: number;
      size: number;
      minX: number;
      minY: number;
      maxX: number;
      maxY: number;
    }
    const comps: FgComp[] = [];

    for (let start = 0; start < total; start++) {
      if (isBgMask[start] || fgVisited[start]) continue;

      let cHead = 0;
      let cTail = 0;
      let minX = width;
      let minY = height;
      let maxX = 0;
      let maxY = 0;
      fgVisited[start] = 1;
      compPixels[cTail++] = start;

      while (cHead < cTail) {
        const idx = compPixels[cHead++];
        const x = idx % width;
        const y = (idx - x) / width;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        if (x > 0 && !isBgMask[idx - 1] && !fgVisited[idx - 1]) {
          fgVisited[idx - 1] = 1;
          compPixels[cTail++] = idx - 1;
        }
        if (x + 1 < width && !isBgMask[idx + 1] && !fgVisited[idx + 1]) {
          fgVisited[idx + 1] = 1;
          compPixels[cTail++] = idx + 1;
        }
        if (y > 0 && !isBgMask[idx - width] && !fgVisited[idx - width]) {
          fgVisited[idx - width] = 1;
          compPixels[cTail++] = idx - width;
        }
        if (y + 1 < height && !isBgMask[idx + width] && !fgVisited[idx + width]) {
          fgVisited[idx + width] = 1;
          compPixels[cTail++] = idx + width;
        }
      }

      comps.push({ start, size: cTail, minX, minY, maxX, maxY });
    }

    if (comps.length > 1) {
      comps.sort((a, b) => b.size - a.size);
      const main = comps[0];
      const padX = Math.max(8, Math.round((main.maxX - main.minX) * 0.35));
      const padY = Math.max(8, Math.round((main.maxY - main.minY) * 0.35));
      const minKeepSize = Math.max(18, Math.floor(main.size * 0.025));

      fgVisited.fill(0);
      for (let ci = 1; ci < comps.length; ci++) {
        const comp = comps[ci];
        const insideMainZone =
          comp.maxX >= main.minX - padX &&
          comp.minX <= main.maxX + padX &&
          comp.maxY >= main.minY - padY &&
          comp.minY <= main.maxY + padY;

        if (comp.size < minKeepSize || !insideMainZone) {
          let cHead = 0;
          let cTail = 0;
          fgVisited[comp.start] = 1;
          compPixels[cTail++] = comp.start;
          isBgMask[comp.start] = 1;

          while (cHead < cTail) {
            const idx = compPixels[cHead++];
            const x = idx % width;
            const y = (idx - x) / width;

            if (x > 0 && !isBgMask[idx - 1] && !fgVisited[idx - 1]) {
              fgVisited[idx - 1] = 1;
              isBgMask[idx - 1] = 1;
              compPixels[cTail++] = idx - 1;
            }
            if (x + 1 < width && !isBgMask[idx + 1] && !fgVisited[idx + 1]) {
              fgVisited[idx + 1] = 1;
              isBgMask[idx + 1] = 1;
              compPixels[cTail++] = idx + 1;
            }
            if (y > 0 && !isBgMask[idx - width] && !fgVisited[idx - width]) {
              fgVisited[idx - width] = 1;
              isBgMask[idx - width] = 1;
              compPixels[cTail++] = idx - width;
            }
            if (y + 1 < height && !isBgMask[idx + width] && !fgVisited[idx + width]) {
              fgVisited[idx + width] = 1;
              isBgMask[idx + width] = 1;
              compPixels[cTail++] = idx + width;
            }
          }
        }
      }
    }
  }

  // 4. Edge color decontamination (halo removal) + smooth alpha feathering
  const orig = new Uint8ClampedArray(data);
  const bgAdj = new Uint8Array(total);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (isBgMask[idx]) continue;
      const n =
        (x > 0 ? isBgMask[idx - 1] : 0) +
        (x + 1 < width ? isBgMask[idx + 1] : 0) +
        (y > 0 ? isBgMask[idx - width] : 0) +
        (y + 1 < height ? isBgMask[idx + width] : 0);
      bgAdj[idx] = n;
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const o = idx * 4;
      if (isBgMask[idx]) {
        data[o + 3] = 0;
        continue;
      }

      const n1 = bgAdj[idx];
      if (n1 > 0) {
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sc = 0;
        for (let dy = -2; dy <= 2; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = ny * width + nx;
            if (!isBgMask[nIdx] && bgAdj[nIdx] === 0) {
              const no = nIdx * 4;
              sr += orig[no];
              sg += orig[no + 1];
              sb += orig[no + 2];
              sc++;
            }
          }
        }
        if (sc > 0) {
          const blend = n1 >= 2 ? 0.65 : 0.45;
          data[o] = Math.round(orig[o] * (1 - blend) + (sr / sc) * blend);
          data[o + 1] = Math.round(orig[o + 1] * (1 - blend) + (sg / sc) * blend);
          data[o + 2] = Math.round(orig[o + 2] * (1 - blend) + (sb / sc) * blend);
        }
        if (hasGreenBackdrop && data[o + 1] > Math.max(data[o], data[o + 2])) {
          data[o + 1] = Math.max(data[o], data[o + 2]);
        }
        data[o + 3] = n1 >= 3 ? 90 : n1 === 2 ? 158 : 220;
      } else {
        data[o + 3] = 255;
      }
    }
  }
}

/**
 * Applies a subtle, halo-free clarity sharpen ONLY to solid interior opaque pixels.
 */
function sharpenOpaqueForeground(data: Uint8ClampedArray, width: number, height: number): void {
  if (width < 4 || height < 4) return;
  const copy = new Uint8ClampedArray(data);
  const amount = 0.28;

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const o = idx * 4;
      if (
        copy[o + 3] < 245 ||
        copy[(idx - 1) * 4 + 3] < 245 ||
        copy[(idx + 1) * 4 + 3] < 245 ||
        copy[(idx - width) * 4 + 3] < 245 ||
        copy[(idx + width) * 4 + 3] < 245
      ) {
        continue;
      }

      const l = (idx - 1) * 4;
      const r = (idx + 1) * 4;
      const u = (idx - width) * 4;
      const d = (idx + width) * 4;

      for (let c = 0; c < 3; c++) {
        const avg = (copy[l + c] + copy[r + c] + copy[u + c] + copy[d + c]) * 0.25;
        const sharpened = copy[o + c] + (copy[o + c] - avg) * amount;
        const contrasted = 128 + (sharpened - 128) * 1.03;
        data[o + c] = contrasted < 0 ? 0 : contrasted > 255 ? 255 : Math.round(contrasted);
      }
    }
  }
}

/**
 * Crops the requested UV quadrant from a loaded HTMLImageElement, removes
 * the studio fabric background at high working resolution, auto-crops tightly
 * to the eyewear silhouette, applies crisp micro-clarity, and returns a 680x490 CanvasTexture.
 */
export function createCutoutTileTexture(
  img: HTMLImageElement,
  uvCrop: [number, number, number, number],
  flipX: boolean,
  anisotropy: number,
): THREE.CanvasTexture {
  const [uo, vo, ur, vr] = uvCrop;
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const sx = Math.round(uo * srcW);
  const sw = Math.max(1, Math.round(ur * srcW));
  const sy = Math.round((1 - vo - vr) * srcH);
  const sh = Math.max(1, Math.round(vr * srcH));

  // Segment at high working resolution preserving crop aspect ratio
  const workW = Math.min(720, Math.max(420, sw));
  const workH = Math.max(1, Math.round(workW * (sh / sw)));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = workW;
  workCanvas.height = workH;
  const wCtx = workCanvas.getContext('2d', { willReadFrequently: true })!;
  wCtx.clearRect(0, 0, workW, workH);

  wCtx.save();
  if (flipX) {
    wCtx.translate(workW, 0);
    wCtx.scale(-1, 1);
  }
  wCtx.imageSmoothingEnabled = true;
  wCtx.imageSmoothingQuality = 'high';
  wCtx.drawImage(img, sx, sy, sw, sh, 0, 0, workW, workH);
  wCtx.restore();

  const imgData = wCtx.getImageData(0, 0, workW, workH);
  removeGreenStudioBackground(imgData.data, workW, workH);
  wCtx.putImageData(imgData, 0, 0);

  // Tightly auto-crop to non-transparent eyewear bounding box so frames stay large & detailed
  let minX = workW;
  let minY = workH;
  let maxX = -1;
  let maxY = -1;
  const px = imgData.data;
  for (let y = 0; y < workH; y++) {
    const row = y * workW;
    for (let x = 0; x < workW; x++) {
      if (px[(row + x) * 4 + 3] >= 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  let cropX = 0;
  let cropY = 0;
  let cropW = workW;
  let cropH = workH;

  if (maxX > minX + 12 && maxY > minY + 12) {
    const fgW = maxX - minX + 1;
    const fgH = maxY - minY + 1;
    const pad = Math.round(Math.max(fgW, fgH) * 0.05);
    cropX = Math.max(0, minX - pad);
    cropY = Math.max(0, minY - pad);
    cropW = Math.min(workW - cropX, fgW + pad * 2);
    cropH = Math.min(workH - cropY, fgH + pad * 2);
  }

  const outW = 640;
  const outH = 460;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true })!;
  outCtx.clearRect(0, 0, outW, outH);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';

  const padOutX = 20;
  const padOutY = 16;
  const scale = Math.min((outW - padOutX * 2) / cropW, (outH - padOutY * 2) / cropH);
  const drawW = Math.round(cropW * scale);
  const drawH = Math.round(cropH * scale);
  const destX = Math.round((outW - drawW) / 2);
  const destY = Math.round((outH - drawH) / 2);

  outCtx.drawImage(workCanvas, cropX, cropY, cropW, cropH, destX, destY, drawW, drawH);

  const outData = outCtx.getImageData(0, 0, outW, outH);
  sharpenOpaqueForeground(outData.data, outW, outH);
  outCtx.putImageData(outData, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}
