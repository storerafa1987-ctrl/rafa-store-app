import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  formatPrice,
  SPATIAL_TILES,
  type SpatialGalleryTile,
} from '../shared/catalog';
import { createCutoutTileTexture } from '../three/cutoutTexture';
import {
  cellHash,
  clamp,
  computeGridSpacing,
  computeLatticeDimensions,
  computeLensCellPose,
  damp,
  easeInOutCubic,
  lerp,
  mod,
} from '../three/lensMath';
import { afterSoftwareDraw, detectSoftwareWebGL } from '../three/softwareGl';
import { SafeImage } from './SafeImage';

type LensLayoutMode = 'sphere' | 'grid' | 'flat';
type AngleFilter = SpatialGalleryTile['angleGroup'] | 'all';

interface LensGallery3DProps {
  onSelectProduct: (productId: string, preferredImage?: string) => void;
}

const ANGLE_FILTERS: Array<{ id: AngleFilter; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'estudio', label: 'Estudio' },
  { id: 'frontal', label: 'Frontal' },
  { id: 'tres-cuartos', label: 'Tres Cuartos' },
  { id: 'perfil', label: 'Perfil' },
];

export function LensGallery3D({ onSelectProduct }: LensGallery3DProps) {
  const [mode, setMode] = useState<LensLayoutMode>('sphere');
  const [angleFilter, setAngleFilter] = useState<AngleFilter>('all');
  const [hoveredTile, setHoveredTile] = useState<SpatialGalleryTile | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [cutoutsReady, setCutoutsReady] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const onSelectRef = useRef(onSelectProduct);
  onSelectRef.current = onSelectProduct;

  const availableAngleFilters = useMemo(
    () =>
      ANGLE_FILTERS.filter(
        (f) => f.id === 'all' || SPATIAL_TILES.some((t) => t.angleGroup === f.id),
      ),
    [],
  );

  const filteredTiles = useMemo(() => {
    const base =
      angleFilter === 'all'
        ? SPATIAL_TILES
        : SPATIAL_TILES.filter((t) => t.angleGroup === angleFilter);
    return [...base].sort((a, b) => cellHash(a.id.length, a.priceCents + a.title.length, 17) - cellHash(b.id.length, b.priceCents + b.title.length, 17));
  }, [angleFilter]);

  const simRef = useRef({
    mode: 'sphere' as LensLayoutMode,
    tiles: filteredTiles,
    zoom: 0,
    targetZoom: 0,
    flat: 0,
    targetFlat: 0,
    panX: 0,
    panY: 0,
    targetPanX: 0,
    targetPanY: 0,
    hoverTurnX: 0,
    hoverTurnY: 0,
    cursorX: 0,
    cursorY: 0,
    rawCursorX: 0,
    rawCursorY: 0,
    cursorPresent: 0,
    targetCursorPresent: 0,
    dragging: false,
    dragDistance: 0,
  });

  simRef.current.mode = mode;
  simRef.current.tiles = filteredTiles;
  simRef.current.targetZoom = mode === 'grid' ? 1 : 0;
  simRef.current.targetFlat = mode === 'flat' ? 1 : 0;

  const wakeLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    wakeLoopRef.current?.();
  }, [mode, filteredTiles]);

  // Dynamic animated topographic contours & golden light motes backdrop
  useEffect(() => {
    const bg = bgCanvasRef.current;
    const container = stageRef.current;
    if (!bg || !container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let vw = 0;
    let vh = 0;
    let cols = 0;
    let rows = 0;
    const step = 14;
    let baseField = new Float32Array(0);
    let ctx: CanvasRenderingContext2D | null = null;

    const hash2 = (x: number, y: number) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const valueNoise = (x: number, y: number) => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy);
      const b = hash2(ix + 1, iy);
      const c = hash2(ix, iy + 1);
      const d = hash2(ix + 1, iy + 1);
      return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
    };
    const fbm = (px: number, py: number) => {
      const x = px / 340 + 3.2;
      const y = py / 340 + 1.7;
      return (
        valueNoise(x, y) * 0.62 +
        valueNoise(2.1 * x + 7, 2.1 * y + 3) * 0.28 +
        valueNoise(4.3 * x + 1, 4.3 * y + 9) * 0.1
      );
    };

    const rebuildField = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      vw = Math.max(container.clientWidth, 320);
      vh = Math.max(container.clientHeight, 360);
      bg.width = Math.max(1, Math.floor(vw * dpr));
      bg.height = Math.max(1, Math.floor(vh * dpr));
      ctx = bg.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.ceil(vw / step) + 1;
      rows = Math.ceil(vh / step) + 1;
      baseField = new Float32Array(cols * rows);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          baseField[r * cols + c] = fbm(c * step, r * step);
        }
      }
    };

    const drawDynamicContours = (phase: number) => {
      if (!ctx || cols < 2 || rows < 2) return;

      // Soft warm ambient silk gradient behind the sphere
      const bgGrad = ctx.createLinearGradient(0, 0, vw, vh);
      bgGrad.addColorStop(0, '#F3EFE7');
      bgGrad.addColorStop(0.5, '#ECE6DA');
      bgGrad.addColorStop(1, '#E8DFD1');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, vw, vh);

      const sim = simRef.current;
      const gx1 = vw * (0.5 + Math.sin(phase * 0.6) * 0.12 + sim.cursorX * 0.00018);
      const gy1 = vh * (0.48 + Math.cos(phase * 0.45) * 0.1 - sim.cursorY * 0.00018);
      const aura = ctx.createRadialGradient(gx1, gy1, 20, gx1, gy1, Math.max(vw, vh) * 0.46);
      aura.addColorStop(0, 'rgba(218, 186, 130, 0.26)');
      aura.addColorStop(0.55, 'rgba(182, 118, 128, 0.09)');
      aura.addColorStop(1, 'rgba(239, 236, 229, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, vw, vh);

      // Modulated kinetic topographic contour field
      const shiftX = Math.sin(phase * 0.4) * 0.12 + sim.panX * 0.06;
      const shiftY = Math.cos(phase * 0.32) * 0.12 + sim.panY * 0.06;
      const dynamicField = new Float32Array(cols * rows);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wave = Math.sin(c * 0.24 + phase + shiftX) * Math.cos(r * 0.22 - phase * 0.7 + shiftY) * 0.045;
          dynamicField[r * cols + c] = baseField[r * cols + c] + wave;
        }
      }

      ctx.strokeStyle = 'rgba(166, 130, 78, 0.25)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let iso = 0.22; iso <= 0.86; iso += 0.065) {
        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols - 1; c++) {
            const v0 = dynamicField[r * cols + c];
            const v1 = dynamicField[r * cols + c + 1];
            const v2 = dynamicField[(r + 1) * cols + c + 1];
            const v3 = dynamicField[(r + 1) * cols + c];
            const mask =
              (v0 > iso ? 8 : 0) | (v1 > iso ? 4 : 0) | (v2 > iso ? 2 : 0) | (v3 > iso ? 1 : 0);
            if (mask === 0 || mask === 15) continue;
            const x = c * step;
            const y = r * step;
            const interp = (a: number, b: number) => clamp((iso - a) / (b - a || 1e-5), 0, 1);
            const pts: Array<[number, number]> = [];
            if ((v0 > iso) !== (v1 > iso)) pts.push([x + interp(v0, v1) * step, y]);
            if ((v1 > iso) !== (v2 > iso)) pts.push([x + step, y + interp(v1, v2) * step]);
            if ((v3 > iso) !== (v2 > iso)) pts.push([x + interp(v3, v2) * step, y + step]);
            if ((v0 > iso) !== (v3 > iso)) pts.push([x, y + interp(v0, v3) * step]);
            if (pts.length >= 2) {
              ctx.moveTo(pts[0][0], pts[0][1]);
              ctx.lineTo(pts[1][0], pts[1][1]);
            }
          }
        }
      }
      ctx.stroke();

      // Subtle floating gold bokeh motes behind the cutout sphere
      for (let m = 0; m < 18; m++) {
        const mx = ((m * 173.3 + Math.sin(phase * 0.5 + m) * 28) % vw + vw) % vw;
        const my = ((m * 97.7 + Math.cos(phase * 0.4 + m * 1.3) * 22) % vh + vh) % vh;
        const radius = 1.6 + (m % 3) * 0.9;
        const alpha = 0.16 + 0.14 * Math.sin(phase + m * 0.9);
        ctx.fillStyle = `rgba(166, 130, 78, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(mx, my, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    rebuildField();
    drawDynamicContours(0.4);

    let disposed = false;
    let timerId = 0;
    let phase = 0.4;

    if (!isSoftwareGl && !reducedMotion) {
      const tick = () => {
        if (disposed) return;
        phase += 0.024;
        drawDynamicContours(phase);
        timerId = window.setTimeout(() => requestAnimationFrame(tick), 42);
      };
      timerId = window.setTimeout(() => requestAnimationFrame(tick), 42);
    }

    const ro = new ResizeObserver(() => {
      rebuildField();
      drawDynamicContours(phase);
    });
    ro.observe(container);
    return () => {
      disposed = true;
      clearTimeout(timerId);
      ro.disconnect();
    };
  }, []);

  // Three.js Azimuthal Lens Sphere + Infinite Pan Grid
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const container = stageRef.current;
    if (!glCanvas || !container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: glCanvas,
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackMode(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const fov = 35;
    const camera = new THREE.PerspectiveCamera(fov, 1, 10, 5000);

    const updateSize = () => {
      const vw = Math.max(container.clientWidth, 320);
      const vh = Math.max(container.clientHeight, 360);
      renderer.setSize(vw, vh, false);
      camera.aspect = vw / vh;
      camera.position.set(0, 0, vh / 2 / Math.tan((fov * Math.PI) / 360));
      camera.updateProjectionMatrix();
    };
    updateSize();

    let disposed = false;

    // Load distinct sunglasses images and strip studio backgrounds into crisp 640x460 cutout textures
    const loader = new THREE.TextureLoader();
    const baseTextures = new Map<string, THREE.Texture>();
    const tileTextures = new Map<string, THREE.Texture>();
    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

    const uniqueUrls = Array.from(new Set(SPATIAL_TILES.map((t) => t.imageUrl)));
    const pendingCutouts: Array<() => void> = [];
    let completedUrls = 0;
    let queueScheduled = false;

    const drainCutoutQueue = () => {
      queueScheduled = false;
      if (disposed) return;
      const batchLimit = 4;
      let processed = 0;
      while (pendingCutouts.length > 0 && processed < batchLimit) {
        const job = pendingCutouts.shift();
        job?.();
        processed++;
      }
      wakeLoopRef.current?.();
      if (pendingCutouts.length > 0) {
        queueScheduled = true;
        window.setTimeout(drainCutoutQueue, 0);
      } else if (completedUrls >= uniqueUrls.length) {
        setCutoutsReady(true);
      }
    };

    const scheduleQueue = () => {
      if (!queueScheduled && !disposed) {
        queueScheduled = true;
        window.setTimeout(drainCutoutQueue, 0);
      }
    };

    for (const url of uniqueUrls) {
      const tex = loader.load(
        url,
        (loadedTex) => {
          completedUrls++;
          if (disposed) return;
          const img = loadedTex.image as HTMLImageElement | undefined;
          if (!img) {
            if (completedUrls >= uniqueUrls.length && pendingCutouts.length === 0) {
              setCutoutsReady(true);
            }
            return;
          }
          for (const tile of SPATIAL_TILES) {
            if (tile.imageUrl !== url) continue;
            pendingCutouts.push(() => {
              if (disposed) return;
              const cutoutTex = createCutoutTileTexture(
                img,
                tile.uvCrop,
                Boolean(tile.flipX),
                maxAniso,
              );
              tileTextures.set(tile.id, cutoutTex);
            });
          }
          scheduleQueue();
        },
        undefined,
        () => {
          completedUrls++;
          if (!disposed && completedUrls >= uniqueUrls.length && pendingCutouts.length === 0) {
            setCutoutsReady(true);
          }
        },
      );
      tex.colorSpace = THREE.SRGBColorSpace;
      baseTextures.set(url, tex);
    }

    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const poolSize = 128;
    const meshPool: Array<{
      mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
      tile: SpatialGalleryTile | null;
      screenX: number;
      screenY: number;
      drawW: number;
      drawH: number;
    }> = [];

    for (let k = 0; k < poolSize; k++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        alphaTest: 0.015,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
      });
      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      meshPool.push({ mesh, tile: null, screenX: 0, screenY: 0, drawW: 0, drawH: 0 });
    }

    // Pointer & drag interaction
    let lastPointerX = 0;
    let lastPointerY = 0;

    const toStageCoords = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      return {
        x: clientX - rect.left - rect.width / 2,
        y: -(clientY - rect.top - rect.height / 2),
        vw: rect.width,
        vh: rect.height,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      simRef.current.dragging = true;
      simRef.current.dragDistance = 0;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      glCanvas.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const coords = toStageCoords(e.clientX, e.clientY);
      simRef.current.rawCursorX = coords.x;
      simRef.current.rawCursorY = coords.y;
      simRef.current.targetCursorPresent = 1;

      if (simRef.current.dragging) {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        simRef.current.dragDistance += Math.hypot(dx, dy);
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;

        const { sp, rowSp } = computeGridSpacing(coords.vw, coords.vh);
        const Rs = coords.vw < 700 ? Math.min(coords.vw * 0.44, coords.vh * 0.34) : Math.min(coords.vw * 0.36, coords.vh * 0.41);
        const s0 = 0.3 * Rs;
        const stepX = lerp(s0, sp, simRef.current.zoom);
        const stepY = lerp(s0 * 0.78, rowSp, simRef.current.zoom);

        simRef.current.targetPanX += dx / Math.max(40, stepX);
        simRef.current.targetPanY += dy / Math.max(40, stepY);
        simRef.current.panX = simRef.current.targetPanX;
        simRef.current.panY = simRef.current.targetPanY;
      }
      wakeLoopRef.current?.();
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasClick = simRef.current.dragDistance < 8;
      simRef.current.dragging = false;
      glCanvas.releasePointerCapture?.(e.pointerId);

      if (wasClick) {
        const coords = toStageCoords(e.clientX, e.clientY);
        let bestTile: SpatialGalleryTile | null = null;
        let bestDist = Infinity;
        for (const slot of meshPool) {
          if (!slot.mesh.visible || !slot.tile) continue;
          const halfW = slot.drawW / 2;
          const halfH = slot.drawH / 2;
          if (
            Math.abs(coords.x - slot.screenX) <= halfW &&
            Math.abs(coords.y - slot.screenY) <= halfH
          ) {
            const dist = Math.hypot(coords.x - slot.screenX, coords.y - slot.screenY);
            if (dist < bestDist) {
              bestDist = dist;
              bestTile = slot.tile;
            }
          }
        }
        if (bestTile) {
          onSelectRef.current(bestTile.productId, bestTile.imageUrl);
        }
      }
    };

    const onPointerLeave = () => {
      simRef.current.targetCursorPresent = 0;
      simRef.current.dragging = false;
      setHoveredTile(null);
      wakeLoopRef.current?.();
    };

    const onWheel = (e: WheelEvent) => {
      if (simRef.current.mode !== 'grid') return;
      e.preventDefault();
      const vw = container.clientWidth;
      const vh = container.clientHeight;
      const { sp, rowSp } = computeGridSpacing(vw, vh);
      const dx = e.shiftKey ? e.deltaY : e.deltaX;
      const dy = e.shiftKey ? 0 : e.deltaY;
      simRef.current.targetPanX -= dx / sp;
      simRef.current.targetPanY += dy / rowSp;
      wakeLoopRef.current?.();
    };

    glCanvas.addEventListener('pointerdown', onPointerDown);
    glCanvas.addEventListener('pointermove', onPointerMove);
    glCanvas.addEventListener('pointerup', onPointerUp);
    glCanvas.addEventListener('pointerleave', onPointerLeave);
    glCanvas.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      updateSize();
      wakeLoopRef.current?.();
    });
    ro.observe(container);

    let rafId = 0;
    let timerId = 0;
    let busy = false;
    let dirty = false;
    let lastNow = performance.now();

    const stepAndDraw = () => {
      if (disposed) return;
      if (busy) {
        dirty = true;
        return;
      }
      busy = true;
      rafId = requestAnimationFrame((now) => {
        if (disposed) return;
        dirty = false;
        const dt = Math.min((now - lastNow) / 1000, 0.05) || 0.016;
        lastNow = now;

        const sim = simRef.current;
        const vw = Math.max(container.clientWidth, 320);
        const vh = Math.max(container.clientHeight, 360);
        const Rs = vw < 700 ? Math.min(vw * 0.44, vh * 0.34) : Math.min(vw * 0.36, vh * 0.41);
        const cy = -0.01 * vh;
        const s0 = 0.3 * Rs;

        if (isSoftwareGl) {
          sim.zoom = sim.targetZoom;
          sim.flat = sim.targetFlat;
          sim.cursorX = sim.rawCursorX;
          sim.cursorY = sim.rawCursorY;
          sim.cursorPresent = sim.targetCursorPresent;
          sim.hoverTurnX = 0;
          sim.hoverTurnY = 0;
          sim.panX = sim.targetPanX;
          sim.panY = sim.targetPanY;
        } else {
          sim.zoom = damp(sim.zoom, sim.targetZoom, 0.18, dt);
          sim.flat = damp(sim.flat, sim.targetFlat, 0.24, dt);
          sim.cursorX = damp(sim.cursorX, sim.rawCursorX, 0.1, dt);
          sim.cursorY = damp(sim.cursorY, sim.rawCursorY, 0.1, dt);
          sim.cursorPresent = damp(sim.cursorPresent, sim.targetCursorPresent, 0.22, dt);

          // Idle slow turn in sphere mode when cursor not hovering
          if (sim.mode === 'sphere' && !sim.dragging) {
            const idleRate = dt * 0.065 * (1 - sim.cursorPresent);
            sim.panX += idleRate;
            sim.targetPanX += idleRate;
          }

          // Rim turning on outer edge of lens
          const mx = sim.cursorX / Rs;
          const my = (sim.cursorY - cy) / Rs;
          const mr = Math.hypot(mx, my);
          const rimWeight =
            sim.cursorPresent *
            (1 - sim.zoom) *
            (1 - sim.flat) *
            clamp((mr - 0.85) / 0.3, 0, 1) *
            clamp((1.45 - mr) / 0.25, 0, 1);
          sim.hoverTurnX = damp(sim.hoverTurnX, -mx * 1.8 * rimWeight, 0.55, dt);
          sim.hoverTurnY = damp(sim.hoverTurnY, my * 1.8 * rimWeight, 0.55, dt);

          sim.panX = damp(sim.panX, sim.targetPanX, 0.26, dt);
          sim.panY = damp(sim.panY, sim.targetPanY, 0.26, dt);
        }

        const ox = sim.panX + sim.hoverTurnX;
        const oy = sim.panY + sim.hoverTurnY;

        const subset = sim.tiles.length > 0 ? sim.tiles : SPATIAL_TILES;
        const n = subset.length;
        const { cols, rows } = computeLatticeDimensions(n);
        const { sp, rowSp, slotWidth } = computeGridSpacing(vw, vh);

        const zoomEase = easeInOutCubic(sim.zoom);
        const flatEase = easeInOutCubic(sim.flat);

        const r0 = lerp(1.25 * s0, 0.55 * sp, zoomEase);
        const amp = lerp(0.5, 0.18, zoomEase) * (1 - flatEase * 0.6);

        let slotIdx = 0;
        let hoveredHit: SpatialGalleryTile | null = null;
        let hoveredBestDist = Infinity;

        if (sim.flat > 0.5) {
          // Flat block: exactly 1 copy of subset centered cleanly & large enough to inspect clearly
          const fs = Math.min(
            (0.9 * vw) / (Math.max(cols, 3) * 1.12),
            (0.84 * vh) / (Math.max(rows, 2) * 0.78),
          );
          const colStep = 1.12 * fs;
          const rowStep = 0.78 * fs;
          for (let idx = 0; idx < n && slotIdx < poolSize; idx++) {
            const r = Math.floor(idx / cols);
            const c = idx % cols;
            const itemsInRow = r === rows - 1 ? n - r * cols : cols;
            const fx = (c - (itemsInRow - 1) / 2) * colStep;
            const fy = ((rows - 1) / 2 - r) * rowStep;
            const w = fs;
            const h = w * 0.72;

            const tile = subset[idx];
            const tex = tileTextures.get(tile.id);
            if (!tex || !tex.image) continue;

            const slot = meshPool[slotIdx++];
            slot.tile = tile;
            slot.screenX = fx;
            slot.screenY = fy;
            slot.drawW = w;
            slot.drawH = h;
            if (slot.mesh.material.map !== tex) {
              slot.mesh.material.map = tex;
              slot.mesh.material.needsUpdate = true;
            }
            slot.mesh.visible = true;
            slot.mesh.position.set(fx, fy, 0);
            slot.mesh.scale.set(w, h, 1);
            slot.mesh.material.opacity = flatEase;
            slot.mesh.renderOrder = idx;

            if (sim.cursorPresent > 0.3) {
              const d = Math.hypot(sim.rawCursorX - fx, sim.rawCursorY - fy);
              if (Math.abs(sim.rawCursorX - fx) <= w / 2 && Math.abs(sim.rawCursorY - fy) <= h / 2 && d < hoveredBestDist) {
                hoveredBestDist = d;
                hoveredHit = tile;
              }
            }
          }
        } else {
          // Infinite Lattice (Sphere Lens -> Unwrapped Grid)
          const rangeI = zoomEase > 0.3 ? Math.ceil(vw / sp / 2) + 2 : 6;
          const rangeJ = zoomEase > 0.3 ? Math.ceil(vh / rowSp / 2) + 2 : 6;
          const baseI = Math.round(-ox);
          const baseJ = Math.round(-oy);

          for (let dj = -rangeJ; dj <= rangeJ && slotIdx < poolSize; dj++) {
            for (let di = -rangeI; di <= rangeI && slotIdx < poolSize; di++) {
              const i = baseI + di;
              const j = baseJ + dj;
              const u = i + ox;
              const v = j + oy;

              const lens = computeLensCellPose(u, v, Rs, cy);
              const gx = u * sp;
              const gy = -v * rowSp;
              const gridVisible = Math.abs(gx) < vw * 0.65 && Math.abs(gy) < vh * 0.65;

              if (!lens.visible && !gridVisible) continue;

              const px = lerp(lens.x, gx, zoomEase);
              const py = lerp(lens.y, gy, zoomEase);
              const baseW = lerp(lens.width, slotWidth, zoomEase);
              const hFactor = lerp(lens.heightFactor, 1, zoomEase);
              const alpha = lerp(lens.opacity, gridVisible ? 1 : 0, zoomEase);
              if (alpha <= 0.004 || baseW <= 1) continue;

              // Cursor magnifier
              const dx = px - sim.cursorX;
              const dy = py - sim.cursorY;
              const dist = Math.hypot(dx, dy);
              const g = Math.exp(-(dist * dist) / (r0 * r0)) * sim.cursorPresent;
              const finalX = px + dx * amp * g * 0.5;
              const finalY = py + dy * amp * g * 0.5;
              const finalW = baseW * (1 + amp * g);
              const finalH = finalW * 0.72 * hFactor;

              const tileIndex = (mod(j, rows) * cols + mod(i, cols)) % n;
              const tile = subset[tileIndex];
              const tex = tileTextures.get(tile.id);
              if (!tex || !tex.image) continue;

              const slot = meshPool[slotIdx++];
              slot.tile = tile;
              slot.screenX = finalX;
              slot.screenY = finalY;
              slot.drawW = finalW;
              slot.drawH = finalH;

              if (slot.mesh.material.map !== tex) {
                slot.mesh.material.map = tex;
                slot.mesh.material.needsUpdate = true;
              }
              slot.mesh.visible = true;
              slot.mesh.position.set(finalX, finalY, 0);
              slot.mesh.scale.set(finalW, finalH, 1);
              slot.mesh.material.opacity = alpha * (1 - flatEase);
              slot.mesh.renderOrder = Math.round(10 * lens.z) + Math.round(5000 * g);

              if (sim.cursorPresent > 0.3 && !sim.dragging) {
                if (
                  Math.abs(sim.rawCursorX - finalX) <= finalW / 2 &&
                  Math.abs(sim.rawCursorY - finalY) <= finalH / 2 &&
                  dist < hoveredBestDist
                ) {
                  hoveredBestDist = dist;
                  hoveredHit = tile;
                }
              }
            }
          }
        }

        for (let k = slotIdx; k < poolSize; k++) {
          meshPool[k].mesh.visible = false;
          meshPool[k].tile = null;
        }

        setHoveredTile((prev) => (prev?.id === hoveredHit?.id ? prev : hoveredHit));

        renderer.render(scene, camera);

        const done = () => {
          busy = false;
          if (disposed) return;
          const animating =
            dirty ||
            Math.abs(sim.zoom - sim.targetZoom) > 0.002 ||
            Math.abs(sim.flat - sim.targetFlat) > 0.002 ||
            Math.abs(sim.panX - sim.targetPanX) > 0.002 ||
            Math.abs(sim.panY - sim.targetPanY) > 0.002 ||
            Math.abs(sim.cursorPresent - sim.targetCursorPresent) > 0.01 ||
            (!isSoftwareGl && sim.mode === 'sphere');
          if (animating) {
            stepAndDraw();
          }
        };

        if (isSoftwareGl) {
          timerId = afterSoftwareDraw(renderer, done);
        } else {
          done();
        }
      });
    };

    wakeLoopRef.current = stepAndDraw;
    stepAndDraw();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      glCanvas.removeEventListener('pointerdown', onPointerDown);
      glCanvas.removeEventListener('pointermove', onPointerMove);
      glCanvas.removeEventListener('pointerup', onPointerUp);
      glCanvas.removeEventListener('pointerleave', onPointerLeave);
      glCanvas.removeEventListener('wheel', onWheel);
      planeGeo.dispose();
      meshPool.forEach((s) => s.mesh.material.dispose());
      tileTextures.forEach((t) => t.dispose());
      baseTextures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, []);

  return (
    <section
      id="galeria-espacial"
      aria-label="Galería Espacial 3D Rafa Store"
      className="border-y border-[#181615]/10 bg-[#EFECE5]/70 py-16 md:py-24"
    >
      <div className="mx-auto max-w-[1320px] px-5 md:px-10">
        <div className="mb-8 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl font-medium tracking-tight text-[#181615] md:text-5xl text-balance">
              Gafas
            </h2>
          </div>

          {/* Mode + Angle Segmented Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Modo de visualización espacial"
              className="inline-flex items-center gap-1 rounded-full border border-[#181615]/12 bg-white p-1"
            >
              <button
                type="button"
                onClick={() => setMode('sphere')}
                className={`whitespace-nowrap shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'sphere'
                    ? 'bg-[#181615] text-[#FAF8F5]'
                    : 'text-[#5C554E] hover:text-[#181615]'
                }`}
              >
                Esfera 3D
              </button>
              <button
                type="button"
                onClick={() => setMode('grid')}
                className={`whitespace-nowrap shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'grid'
                    ? 'bg-[#181615] text-[#FAF8F5]'
                    : 'text-[#5C554E] hover:text-[#181615]'
                }`}
              >
                Cuadrícula libre
              </button>
              <button
                type="button"
                onClick={() => setMode('flat')}
                className={`whitespace-nowrap shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'flat'
                    ? 'bg-[#181615] text-[#FAF8F5]'
                    : 'text-[#5C554E] hover:text-[#181615]'
                }`}
              >
                Vista plana
              </button>
            </div>

            {availableAngleFilters.length > 2 && (
              <div
                role="group"
                aria-label="Filtrar ángulos de gafas"
                className="inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-[#181615]/12 bg-white p-1"
              >
                {availableAngleFilters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAngleFilter(f.id)}
                    className={`whitespace-nowrap shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      angleFilter === f.id
                        ? 'bg-[#7A283B] text-white'
                        : 'text-[#5C554E] hover:text-[#181615]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* WebGL Lens Stage */}
        {fallbackMode ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {filteredTiles.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => onSelectProduct(tile.productId, tile.imageUrl)}
                className="group overflow-hidden rounded-xl border border-[#181615]/10 bg-white text-left"
              >
                <SafeImage
                  src={tile.imageUrl}
                  alt={tile.title}
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="p-3">
                  <p className="text-xs text-[#5C554E]">{tile.subtitle}</p>
                  <p className="mt-0.5 text-sm font-medium text-[#181615]">{tile.title}</p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div
            ref={stageRef}
            data-testid="lens-gallery-stage"
            data-cutouts-ready={cutoutsReady ? 'true' : 'false'}
            className="relative h-[500px] w-full overflow-hidden rounded-2xl border border-[#181615]/10 bg-[#EFECE5] md:h-[580px]"
          >
            <canvas
              ref={bgCanvasRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
            <canvas
              ref={glCanvasRef}
              data-testid="lens-gallery-webgl"
              className="relative z-10 h-full w-full cursor-grab active:cursor-grabbing touch-none"
            />

            {/* Clean Hover Readout (no backdrop-blur over WebGL) */}
            <div className="pointer-events-none absolute bottom-5 left-5 right-5 z-20 flex flex-wrap items-center justify-between gap-3">
              <div className="rounded-full border border-[#181615]/12 bg-[#FAF8F5]/95 px-4 py-2 text-xs text-[#181615]">
                {hoveredTile ? (
                  <span>
                    <strong className="font-semibold">{hoveredTile.title}</strong>
                    <span className="mx-2 text-[#5C554E]">·</span>
                    <span className="font-mono-tabular text-[#7A283B]">
                      {formatPrice(hoveredTile.priceCents)}
                    </span>
                  </span>
                ) : (
                  <span className="text-[#5C554E]">
                    Arrastra para explorar · Haz clic en una pieza para inspeccionarla en 3D
                  </span>
                )}
              </div>

              <span className="rounded-full border border-[#181615]/12 bg-[#FAF8F5]/95 px-3.5 py-2 font-mono-tabular text-xs text-[#5C554E]">
                {filteredTiles.length} gafas activas
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
