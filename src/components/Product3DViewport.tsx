import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Product3DType } from '../shared/catalog';
import { createProduct3DModel, type Interactive3DProductHandle } from '../three/productModels';
import { afterSoftwareDraw, detectSoftwareWebGL } from '../three/softwareGl';

interface Product3DViewportProps {
  modelType: Product3DType;
  isOpen: boolean;
  openProgressOverride?: number | null;
  autoRotate?: boolean;
  fallbackImage: string;
  fallbackAlt: string;
  className?: string;
}

export function Product3DViewport({
  modelType,
  isOpen,
  openProgressOverride = null,
  autoRotate = true,
  fallbackImage,
  fallbackAlt,
  className = 'h-[420px] w-full',
}: Product3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef({
    targetOpen: isOpen ? 1 : 0,
    currentOpen: isOpen ? 1 : 0,
    autoRotate,
    modelType,
  });

  stateRef.current.targetOpen =
    openProgressOverride !== null ? openProgressOverride : isOpen ? 1 : 0;
  stateRef.current.autoRotate = autoRotate;
  stateRef.current.modelType = modelType;

  const triggerRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    triggerRenderRef.current?.();
  }, [isOpen, openProgressOverride, autoRotate, modelType]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    scene.environmentIntensity = 0.65;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(2.55, 2.05, 3.35);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 6.2;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.target.set(0, 0.05, 0);

    // Balanced 3-Point Warm/Cool Studio Lighting
    const hemi = new THREE.HemisphereLight(0xf3eee6, 0xcabfae, 0.52);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.45);
    keyLight.position.set(3.5, 5.2, 3.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.camera.left = -2.5;
      keyLight.shadow.camera.right = 2.5;
      keyLight.shadow.camera.top = 2.5;
      keyLight.shadow.camera.bottom = -2.5;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffe0c4, 0.72);
    rimLight.position.set(-3.4, 2.6, -3.2);
    scene.add(rimLight);

    // Soft studio pedestal disc
    const plinthGeo = new THREE.CylinderGeometry(1.95, 2.05, 0.08, 48);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xd9cfc0,
      roughness: 0.74,
      metalness: 0.04,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.94;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
    let activeType: Product3DType | null = null;
    let modelHandle: Interactive3DProductHandle | null = null;

    const swapModel = (nextType: Product3DType) => {
      if (activeType === nextType && modelHandle) return;
      if (modelHandle) {
        scene.remove(modelHandle.root);
        modelHandle.dispose();
        modelHandle = null;
      }
      modelHandle = createProduct3DModel(nextType, maxAnisotropy, isSoftwareGl);
      activeType = nextType;
      scene.add(modelHandle.root);
      modelHandle.setOpenAmount(stateRef.current.currentOpen, 0);
    };

    swapModel(stateRef.current.modelType);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let userDragging = false;

    const scheduleRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;
        elapsed += dt;

        if (activeType !== stateRef.current.modelType) {
          swapModel(stateRef.current.modelType);
        }

        const diff = Math.abs(stateRef.current.targetOpen - stateRef.current.currentOpen);
        if (diff > 0.001) {
          stateRef.current.currentOpen = THREE.MathUtils.damp(
            stateRef.current.currentOpen,
            stateRef.current.targetOpen,
            6.5,
            dt || 0.016,
          );
        } else {
          stateRef.current.currentOpen = stateRef.current.targetOpen;
        }

        if (modelHandle) {
          modelHandle.setOpenAmount(stateRef.current.currentOpen, elapsed);
          if (stateRef.current.autoRotate && !userDragging && !isSoftwareGl) {
            modelHandle.root.rotation.y += dt * 0.28;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const finish = () => {
          renderBusy = false;
          if (disposed) return;
          const needsMore =
            renderDirty ||
            Math.abs(stateRef.current.targetOpen - stateRef.current.currentOpen) > 0.002 ||
            (stateRef.current.autoRotate && !isSoftwareGl);
          if (needsMore) {
            scheduleRender();
          }
        };

        if (isSoftwareGl) {
          timerId = afterSoftwareDraw(renderer, finish);
        } else {
          finish();
        }
      });
    };

    triggerRenderRef.current = scheduleRender;

    const onControlStart = () => {
      userDragging = true;
    };
    const onControlEnd = () => {
      userDragging = false;
    };
    const onControlChange = () => {
      scheduleRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);
    controls.addEventListener('change', onControlChange);

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 260);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      scheduleRender();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    scheduleRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      if (modelHandle) {
        modelHandle.dispose();
      }
      plinthGeo.dispose();
      plinthMat.dispose();
      envTexture.dispose();
      renderer.dispose();
    };
  }, []);

  if (contextLost) {
    return (
      <div className={`relative overflow-hidden rounded-2xl bg-[#EFEAE1] ${className}`}>
        <img
          src={fallbackImage}
          alt={fallbackAlt}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-testid={`product-3d-canvas-${modelType}`}
      aria-label={`Visor 3D interactivo de ${fallbackAlt}`}
      className={`relative cursor-grab active:cursor-grabbing select-none overflow-hidden rounded-2xl bg-gradient-to-b from-[#F4F0E8] to-[#E6DFD3] ${className}`}
    />
  );
}
