import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Maximize2,
  Orbit,
  RotateCcw,
  AlertTriangle,
  Layers,
  Activity,
} from 'lucide-react';
import type { OrganId, PKSimulationOutput } from '../../clinical/types';
import {
  loadRealMedicalAtlas,
  type AtlasLoadProgress,
  type LoadedMedicalAtlas,
} from './atlasLoader';

interface BodyAtlas3DProps {
  currentHour: number;
  simOutput: PKSimulationOutput;
  selectedOrgan: OrganId;
  zoomedOrgan: OrganId | null;
  onSelectOrgan: (organ: OrganId, zoomIn?: boolean) => void;
  onResetZoom: () => void;
  activeCollisions: PKSimulationOutput['collisions'];
  fullStage?: boolean;
  compactGuideMode?: boolean;
}

const ORGAN_LABELS: Record<OrganId, string> = {
  brain: 'Brain',
  lungs: 'Lungs',
  heart: 'Heart',
  liver: 'Liver',
  stomach: 'Stomach',
  kidneys: 'Kidneys',
  blood: 'Bloodstream',
};

const ORGAN_ORDER: OrganId[] = ['brain', 'lungs', 'heart', 'liver', 'stomach', 'kidneys', 'blood'];

// Centered, enlarged real-world meter framing so the figure fills the studio canvas
const DEFAULT_FULL_BODY_TARGET = new THREE.Vector3(0, 1.0, 0.01);
const DEFAULT_FULL_BODY_CAM = new THREE.Vector3(0.06, 1.03, 2.24);

function createMedicalStudioBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createRadialGradient(512, 430, 40, 512, 500, 660);
  bg.addColorStop(0, '#323742');
  bg.addColorStop(0.42, '#242831');
  bg.addColorStop(0.78, '#1a1d24');
  bg.addColorStop(1, '#13151a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1024);

  const topSoft = ctx.createRadialGradient(512, 220, 20, 512, 240, 420);
  topSoft.addColorStop(0, 'rgba(226, 234, 246, 0.08)');
  topSoft.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topSoft;
  ctx.fillRect(0, 0, 1024, 1024);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Reusable zero-GC scratch colors & vectors
const _mid = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _emissiveCrimson = new THREE.Color(0xe11d48);
const _emissiveAmber = new THREE.Color(0xd97706);
const _emissiveTeal = new THREE.Color(0x0d9488);
const _emissiveSelected = new THREE.Color(0xf59e0b);
const _emissiveHover = new THREE.Color(0x94a3b8);
const _emissiveZero = new THREE.Color(0x000000);

function hasWebGLSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (!gl) return false;
    (gl as WebGLRenderingContext).getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function BodyAtlas3D({
  currentHour,
  simOutput,
  selectedOrgan,
  zoomedOrgan,
  onSelectOrgan,
  onResetZoom,
  activeCollisions,
  fullStage = false,
  compactGuideMode = false,
}: BodyAtlas3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const leaderSvgRef = useRef<SVGSVGElement | null>(null);
  const leaderLineRef = useRef<SVGLineElement | null>(null);
  const leaderDotRef = useRef<SVGCircleElement | null>(null);
  const leaderHaloRef = useRef<SVGCircleElement | null>(null);
  const leaderBoxRef = useRef<HTMLDivElement | null>(null);

  const [showSkin, setShowSkin] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [showVessels, setShowVessels] = useState(true);
  const [autoRotate, setAutoRotate] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return compactGuideMode;
  });
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(() =>
    compactGuideMode || (fullStage && typeof window !== 'undefined' ? window.innerWidth < 640 : false)
  );
  const [hoveredInfo, setHoveredInfo] = useState<{ organId: OrganId; structureName: string } | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [loadProgress, setLoadProgress] = useState<AtlasLoadProgress>({
    loadedFiles: 0,
    totalFiles: 6,
    percent: 0,
    currentLabel: 'Initializing anatomical atlas…',
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const snappedHour = Math.round(currentHour * 2) / 2;
  const organState = simOutput.organStressByHour[snappedHour] ?? simOutput.organStressByHour[0];
  const selectedSnapshot = organState?.[selectedOrgan] ?? {
    therapeuticLoad: 0,
    stressLoad: 0,
    activeDrugs: [],
  };

  // Store live React props in refs so the WebGL scene never tears down on UI updates
  const stateRef = useRef({
    organState,
    selectedOrgan,
    zoomedOrgan,
    showSkin,
    showSkeleton,
    showVessels,
    autoRotate,
    hoveredOrgan: hoveredInfo?.organId ?? null,
    activeCollisions,
    compactGuideMode,
  });
  stateRef.current = {
    organState,
    selectedOrgan,
    zoomedOrgan,
    showSkin,
    showSkeleton,
    showVessels,
    autoRotate,
    hoveredOrgan: hoveredInfo?.organId ?? null,
    activeCollisions,
    compactGuideMode,
  };

  const callbacksRef = useRef({ onSelectOrgan, onResetZoom });
  callbacksRef.current = { onSelectOrgan, onResetZoom };

  const cameraGoalRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: DEFAULT_FULL_BODY_CAM.clone(),
    target: DEFAULT_FULL_BODY_TARGET.clone(),
  });

  const atlasRef = useRef<LoadedMedicalAtlas | null>(null);

  // Smooth exponential camera glide whenever zoomedOrgan changes
  useEffect(() => {
    const atlas = atlasRef.current;
    if (!atlas) return;
    if (zoomedOrgan && atlas.organs[zoomedOrgan]) {
      cameraGoalRef.current.pos.copy(atlas.organs[zoomedOrgan].focusCameraPos);
      cameraGoalRef.current.target.copy(atlas.organs[zoomedOrgan].focusTarget);
      cameraGoalRef.current.active = true;
    } else {
      cameraGoalRef.current.pos.copy(atlas.fullBodyCam);
      cameraGoalRef.current.target.copy(atlas.fullBodyTarget);
      cameraGoalRef.current.active = true;
    }
  }, [zoomedOrgan]);

  // Escape exits macro close-up smoothly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stateRef.current.zoomedOrgan) {
        callbacksRef.current.onResetZoom();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Initialize Three.js Studio Medical Atlas ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    if (!hasWebGLSupport()) {
      setWebglUnavailable(true);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareWebGL();
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const width = Math.max(compactGuideMode ? 240 : 320, container.clientWidth);
    const height = Math.max(compactGuideMode ? 240 : 420, container.clientHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const scene = new THREE.Scene();
    const backdropTexture = createMedicalStudioBackdropTexture();
    scene.background = backdropTexture;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.04, 25);
    camera.position.copy(DEFAULT_FULL_BODY_CAM);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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

    let envTexture: THREE.Texture | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      scene.environmentIntensity = 0.48;
      pmrem.dispose();
    } catch {
      // Continue cleanly without PMREM environment if GPU driver restricts float textures
    }

    const hemi = new THREE.HemisphereLight(0xe4ecf8, 0x221d1b, 0.56);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff6ea, 1.48);
    keyLight.position.set(2.3, 2.5, 2.1);
    keyLight.target.position.set(0, 0.95, 0);
    scene.add(keyLight.target);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      const smSize = isMobile ? 1024 : 2048;
      keyLight.shadow.mapSize.set(smSize, smSize);
      keyLight.shadow.camera.left = -1.1;
      keyLight.shadow.camera.right = 1.1;
      keyLight.shadow.camera.top = 1.15;
      keyLight.shadow.camera.bottom = -1.15;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 7.0;
      keyLight.shadow.bias = -0.00035;
      keyLight.shadow.normalBias = 0.015;
      keyLight.shadow.radius = 3.5;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd2e2f6, 0.44);
    fillLight.position.set(-2.4, 1.25, 1.3);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xe4ecf8, 0.95);
    rimLight.position.set(-1.3, 2.1, -2.4);
    scene.add(rimLight);

    const underFill = new THREE.DirectionalLight(0xffe6d8, 0.24);
    underFill.position.set(0.8, -0.4, 1.5);
    scene.add(underFill);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(DEFAULT_FULL_BODY_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.075;
    controls.enablePan = true;
    controls.panSpeed = 0.55;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.7;
    controls.minDistance = 0.32;
    controls.maxDistance = 4.6;
    controls.minPolarAngle = Math.PI * 0.08;
    controls.maxPolarAngle = Math.PI * 0.9;
    controls.update();

    const onControlStart = () => {
      cameraGoalRef.current.active = false;
      setAutoRotate(false);
    };
    controls.addEventListener('start', onControlStart);

    let disposed = false;
    loadRealMedicalAtlas(isSoftwareGl, (prog) => {
      if (!disposed) setLoadProgress(prog);
    })
      .then((atlas) => {
        if (disposed) {
          atlas.dispose();
          return;
        }
        atlasRef.current = atlas;
        scene.add(atlas.root);

        const zOrg = stateRef.current.zoomedOrgan;
        if (zOrg && atlas.organs[zOrg]) {
          camera.position.copy(atlas.organs[zOrg].focusCameraPos);
          controls.target.copy(atlas.organs[zOrg].focusTarget);
        } else {
          camera.position.copy(atlas.fullBodyCam);
          controls.target.copy(atlas.fullBodyTarget);
        }
        controls.update();

        if (!isSoftwareGl) {
          renderer.compile(scene, camera);
        }
        renderer.render(scene, camera);
        setIsLoaded(true);
      })
      .catch((err) => {
        if (!disposed) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load 3D medical atlas meshes.');
        }
      });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverRaycast = 0;

    const getHitAtPointer = (
      clientX: number,
      clientY: number
    ): { organId: OrganId; structureName: string } | null => {
      const atlas = atlasRef.current;
      if (!atlas) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(atlas.pickables, false);
      for (const hit of hits) {
        if (!hit.object.visible) continue;
        const oid = hit.object.userData.organId as OrganId | undefined;
        if (oid && atlas.organs[oid]) {
          if (oid === 'blood' && !stateRef.current.showVessels) continue;
          const structureName = String(hit.object.userData.anatomicalName || ORGAN_LABELS[oid]);
          return { organId: oid, structureName };
        }
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isMobile) return;
      const now = performance.now();
      if (now - lastHoverRaycast < 65) return;
      lastHoverRaycast = now;
      const hit = getHitAtPointer(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      setHoveredInfo((prev) => {
        if (!prev && !hit) return prev;
        if (prev && hit && prev.organId === hit.organId && prev.structureName === hit.structureName) {
          return prev;
        }
        return hit;
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 6) return;
      const hit = getHitAtPointer(e.clientX, e.clientY);
      if (hit) {
        callbacksRef.current.onSelectOrgan(hit.organId, true);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let lastCollisionKey = '';
    const arcGeosToDispose: THREE.BufferGeometry[] = [];
    const arcMatsToDispose: THREE.Material[] = [];

    const syncCollisionArcs = (
      atlas: LoadedMedicalAtlas,
      collisions: PKSimulationOutput['collisions']
    ) => {
      const key = collisions.map((c) => `${c.organ}:${c.severity}`).join('|');
      if (key === lastCollisionKey) return;
      lastCollisionKey = key;

      while (atlas.collisionArcsGroup.children.length > 0) {
        atlas.collisionArcsGroup.remove(atlas.collisionArcsGroup.children[0]);
      }
      arcGeosToDispose.forEach((g) => g.dispose());
      arcMatsToDispose.forEach((m) => m.dispose());
      arcGeosToDispose.length = 0;
      arcMatsToDispose.length = 0;

      const uniqueOrgans = Array.from(new Set(collisions.map((c) => c.organ)));
      for (const oid of uniqueOrgans) {
        const targetOrgan = atlas.organs[oid];
        if (!targetOrgan || oid === 'blood') continue;
        const startPos = atlas.organs.heart.focusTarget;
        const endPos = targetOrgan.focusTarget;
        _mid.copy(startPos).add(endPos).multiplyScalar(0.5);
        _mid.z += 0.14;
        const curve = new THREE.CatmullRomCurve3([startPos.clone(), _mid.clone(), endPos.clone()]);
        const geo = new THREE.TubeGeometry(curve, 24, 0.0045, 8, false);
        const mat = new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.72,
        });
        arcGeosToDispose.push(geo);
        arcMatsToDispose.push(mat);
        atlas.collisionArcsGroup.add(new THREE.Mesh(geo, mat));
      }
    };

    let stageWidth = width;
    let stageHeight = height;

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(compactGuideMode ? 220 : 300, Math.floor(entry.contentRect.width));
      const h = Math.max(compactGuideMode ? 220 : 380, Math.floor(entry.contentRect.height));
      stageWidth = w;
      stageHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    const startTimeMs = performance.now();
    let lastTickMs = startTimeMs;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const updateLeaderLine = (atlas: LoadedMedicalAtlas) => {
      const svg = leaderSvgRef.current;
      const line = leaderLineRef.current;
      const dot = leaderDotRef.current;
      const halo = leaderHaloRef.current;
      const box = leaderBoxRef.current;
      if (!svg || !line || !dot || !halo || !box) return;

      if (stateRef.current.compactGuideMode) {
        svg.style.opacity = '0';
        box.style.opacity = '0';
        return;
      }

      const activeOrg = atlas.organs[stateRef.current.selectedOrgan];
      if (!activeOrg) {
        svg.style.opacity = '0';
        box.style.opacity = '0';
        return;
      }

      _proj.copy(activeOrg.focusTarget).project(camera);
      const visibleInFront = _proj.z >= -1 && _proj.z <= 1;
      if (!visibleInFront) {
        svg.style.opacity = '0';
        box.style.opacity = '0';
        return;
      }

      const organX = ((_proj.x + 1) * 0.5) * stageWidth;
      const organY = ((1 - _proj.y) * 0.5) * stageHeight;

      const clampedOrganX = Math.max(18, Math.min(stageWidth - 18, organX));
      const clampedOrganY = Math.max(18, Math.min(stageHeight - 18, organY));

      // Anchor the label cleanly in the top-right corner of the viewport so it never covers the organ
      const labelAnchorX = Math.max(150, stageWidth - 170);
      const labelAnchorY = 34;

      svg.style.opacity = '1';
      box.style.opacity = '1';
      line.setAttribute('x1', clampedOrganX.toFixed(1));
      line.setAttribute('y1', clampedOrganY.toFixed(1));
      line.setAttribute('x2', labelAnchorX.toFixed(1));
      line.setAttribute('y2', labelAnchorY.toFixed(1));
      dot.setAttribute('cx', clampedOrganX.toFixed(1));
      dot.setAttribute('cy', clampedOrganY.toFixed(1));
      halo.setAttribute('cx', clampedOrganX.toFixed(1));
      halo.setAttribute('cy', clampedOrganY.toFixed(1));
    };

    function tick() {
      if (disposed) return;
      const nowMs = performance.now();
      const delta = Math.min(0.1, Math.max(0.001, (nowMs - lastTickMs) / 1000));
      lastTickMs = nowMs;
      const elapsed = (nowMs - startTimeMs) / 1000;
      const st = stateRef.current;
      const atlas = atlasRef.current;

      controls.autoRotate =
        !prefersReducedMotion && st.autoRotate && !st.zoomedOrgan && !cameraGoalRef.current.active;
      if (cameraGoalRef.current.active) {
        const lambda = prefersReducedMotion || isSoftwareGl ? 18 : 6.4;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraGoalRef.current.pos.x, lambda, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraGoalRef.current.pos.y, lambda, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraGoalRef.current.pos.z, lambda, delta);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, cameraGoalRef.current.target.x, lambda, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, cameraGoalRef.current.target.y, lambda, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, cameraGoalRef.current.target.z, lambda, delta);

        if (
          camera.position.distanceTo(cameraGoalRef.current.pos) < 0.006 &&
          controls.target.distanceTo(cameraGoalRef.current.target) < 0.006
        ) {
          cameraGoalRef.current.active = false;
        }
      }
      controls.update();

      if (atlas) {
        const fadeRate = isSoftwareGl ? 0.6 : 0.2;

        atlas.skinGroup.visible = st.showSkin && !st.zoomedOrgan;
        atlas.skeletonGroup.visible =
          st.showSkeleton && (!st.zoomedOrgan || st.zoomedOrgan === 'brain');
        atlas.vesselsGroup.visible = st.showVessels || st.zoomedOrgan === 'blood';
        atlas.collisionArcsGroup.visible = !st.zoomedOrgan;

        const targetSkullOpacity = st.zoomedOrgan === 'brain' ? 0.16 : 0.28;
        for (let i = 0; i < atlas.skullMaterials.length; i++) {
          const mat = atlas.skullMaterials[i];
          if (!mat.transparent) {
            mat.transparent = true;
            mat.depthWrite = false;
            mat.needsUpdate = true;
          }
          mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetSkullOpacity, fadeRate);
        }

        if (!prefersReducedMotion) {
          const beatCycle = (elapsed * 1.15) % 1;
          const lub = Math.exp(-Math.pow((beatCycle - 0.14) * 18, 2)) * 0.038;
          const dub = Math.exp(-Math.pow((beatCycle - 0.3) * 20, 2)) * 0.018;
          atlas.organs.heart.group.scale.setScalar(1 + lub + dub);

          const breath = Math.sin(elapsed * 1.4) * 0.016;
          atlas.organs.lungs.group.scale.set(1 + breath, 1 + breath * 0.5, 1 + breath * 0.9);
        }

        const collidingOrgansSet = new Set(st.activeCollisions.map((c) => c.organ));
        const pulse = prefersReducedMotion ? 0 : Math.sin(elapsed * 4.0) * 0.1;

        for (const oid of ORGAN_ORDER) {
          const orgRig = atlas.organs[oid];
          const snap = st.organState?.[oid];
          const stress = snap?.stressLoad ?? 0;
          const therap = snap?.therapeuticLoad ?? 0;
          const isCollision = collidingOrgansSet.has(oid);
          const isZoomed = st.zoomedOrgan === oid;
          const isDimmedByZoom = Boolean(st.zoomedOrgan && st.zoomedOrgan !== oid);
          const isHovered = st.hoveredOrgan === oid;
          const isSelected = st.selectedOrgan === oid;

          let emissiveCol = _emissiveZero;
          let emissiveStrength = 0;

          if (isCollision || stress >= 60) {
            emissiveCol = _emissiveCrimson;
            emissiveStrength = (isSelected ? 0.48 : 0.34) + pulse;
          } else if (stress >= 28) {
            emissiveCol = _emissiveAmber;
            emissiveStrength = (isSelected ? 0.4 : 0.24) + (isSelected ? pulse * 0.5 : 0);
          } else if (isSelected) {
            emissiveCol = therap >= 20 ? _emissiveTeal : _emissiveSelected;
            emissiveStrength = 0.34 + pulse * 0.6;
          } else if (therap >= 20) {
            emissiveCol = _emissiveTeal;
            emissiveStrength = 0.2;
          } else if (isHovered) {
            emissiveCol = _emissiveHover;
            emissiveStrength = 0.18;
          }

          for (let mIdx = 0; mIdx < orgRig.materials.length; mIdx++) {
            const mat = orgRig.materials[mIdx];
            const baseOp = orgRig.baseOpacities[mIdx] ?? 1.0;
            mat.emissive.lerp(emissiveCol, 0.22);
            mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, emissiveStrength, 0.22);

            let targetOp = baseOp;
            if (isDimmedByZoom) {
              targetOp = 0.06;
            } else if (isZoomed && oid === 'lungs') {
              targetOp = 0.52;
            } else if (isZoomed && oid === 'stomach' && baseOp < 0.7) {
              targetOp = 0.72;
            }

            if (targetOp < 0.99) {
              if (!mat.transparent) {
                mat.transparent = true;
                mat.depthWrite = false;
                mat.needsUpdate = true;
              }
              mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOp, fadeRate);
            } else {
              mat.opacity = THREE.MathUtils.lerp(mat.opacity, baseOp, fadeRate);
              if (mat.transparent && mat.opacity > 0.96) {
                mat.transparent = false;
                mat.depthWrite = true;
                mat.needsUpdate = true;
              }
            }
          }

          for (let iIdx = 0; iIdx < orgRig.interiorMaterials.length; iIdx++) {
            const mat = orgRig.interiorMaterials[iIdx];
            const targetOp = isDimmedByZoom ? 0.06 : 1.0;
            if (targetOp < 0.99) {
              if (!mat.transparent) {
                mat.transparent = true;
                mat.depthWrite = false;
                mat.needsUpdate = true;
              }
              mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOp, fadeRate);
            } else {
              mat.opacity = THREE.MathUtils.lerp(mat.opacity, 1.0, fadeRate);
              if (mat.transparent && mat.opacity > 0.96) {
                mat.transparent = false;
                mat.depthWrite = true;
                mat.needsUpdate = true;
              }
            }
          }
        }

        syncCollisionArcs(atlas, st.activeCollisions);
        updateLeaderLine(atlas);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      arcGeosToDispose.forEach((g) => g.dispose());
      arcMatsToDispose.forEach((m) => m.dispose());
      atlasRef.current?.dispose();
      atlasRef.current = null;
      backdropTexture.dispose();
      envTexture?.dispose();
      renderer.dispose();
    };
  }, []);

  const formatHour = (h: number) => {
    const hrs = Math.floor(h);
    const mins = Math.round((h - hrs) * 60);
    return `T+${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  };

  const activeOrganForLabel: OrganId = selectedOrgan;
  const activeOrganHasClash = activeCollisions.some((c) => c.organ === activeOrganForLabel);

  return (
    <div
      className={
        compactGuideMode
          ? 'flex flex-col w-full h-full min-h-[280px] rounded-3xl overflow-hidden border border-[#2A2F3B] bg-[#16181E] text-[#F4F5F7] shadow-xs pointer-events-none select-none'
          : fullStage
          ? 'flex flex-col w-full h-full rounded-3xl overflow-hidden border border-[#D6D0C2] bg-[#16181E] text-[#F4F5F7] shadow-xs'
          : 'flex flex-col w-full h-[580px] sm:h-[660px] rounded-3xl overflow-hidden border border-[#D6D0C2] bg-[#16181E] text-[#F4F5F7] shadow-xs'
      }
      data-testid={compactGuideMode ? 'guide-body-atlas-3d' : 'body-atlas-3d'}
      data-atlas-loaded={isLoaded ? 'true' : 'false'}
    >
      {/* Accessible screen-reader text alternative for the 3D canvas */}
      <div className="sr-only" aria-live="polite">
        Interactive 3D anatomical atlas at {formatHour(currentHour)}. Currently focused on{' '}
        {ORGAN_LABELS[activeOrganForLabel]}: medicine effect {selectedSnapshot.therapeuticLoad}%,
        relative load {selectedSnapshot.stressLoad}%
        {activeOrganHasClash ? ', with an active medication clash flagged here' : ''}.
      </div>

      {/* Top Studio Header Bar — always synced to selectedOrgan */}
      <div
        className={`shrink-0 ${
          compactGuideMode ? 'px-3 py-1.5' : 'px-4 py-2.5'
        } bg-[#1B1E26] border-b border-[#2B303D] flex flex-wrap items-center justify-between gap-2`}
      >
        <div className="min-w-0 flex flex-col">
          <div className="flex items-center flex-wrap gap-2 text-xs font-mono">
            <span className="text-[#F4F5F7] font-semibold">3D Medical Atlas</span>
            <span className="text-[#6F7889]" aria-hidden="true">·</span>
            <span className="text-[#EFB11D] tabular-nums">{formatHour(currentHour)}</span>
            <span className="text-[#6F7889]" aria-hidden="true">·</span>
            <span
              data-testid="viewport-active-organ-label"
              className="text-[#FFA2B6] font-semibold"
            >
              {zoomedOrgan === activeOrganForLabel
                ? `Focused: ${ORGAN_LABELS[activeOrganForLabel]}`
                : `Selected: ${ORGAN_LABELS[activeOrganForLabel]}`}
            </span>
          </div>
          <p className="text-[11px] text-[#C4CBD6] truncate mt-0.5">
            {hoveredInfo
              ? `Hovering ${hoveredInfo.structureName} · Click to focus ${ORGAN_LABELS[hoveredInfo.organId]}`
              : zoomedOrgan
              ? 'Drag to orbit · Press Esc for full body'
              : 'Drag to rotate · Scroll to zoom · Click any organ to focus'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {zoomedOrgan ? (
            <button
              type="button"
              data-testid="reset-full-body-btn"
              onClick={onResetZoom}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C8300B] hover:bg-[#A82705] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              Full Body View
            </button>
          ) : (
            <div className="hidden sm:flex items-center gap-3 text-[11px] font-mono text-[#D6DCE6]">
              <span className="text-[#2DD4BF]">● Effect</span>
              <span className="text-[#EFB11D]">▲ Relative load</span>
              <span className="text-[#FB7185]">✖ Clash</span>
            </div>
          )}
        </div>
      </div>

      {/* Pure 3D WebGL Anatomical Stage with Leader Line Callout & WebGL Fallback */}
      <div
        className={
          compactGuideMode
            ? 'relative flex-1 min-h-[240px] w-full overflow-hidden bg-[#16181E]'
            : 'relative flex-1 min-h-[440px] sm:min-h-[520px] lg:min-h-[560px] w-full overflow-hidden bg-[#16181E]'
        }
      >
        {/* Dedicated isolated WebGL canvas container (zero sibling DOM inside) */}
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />

        {/* Dynamic 2D-Projected Leader Line & Organ Callout (synced to selectedOrgan) */}
        {!compactGuideMode && isLoaded && !webglUnavailable && !loadError && !contextLost && (
          <>
            <svg
              ref={leaderSvgRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 w-full h-full transition-opacity duration-150"
              style={{ opacity: 0 }}
            >
              <line
                ref={leaderLineRef}
                x1="0"
                y1="0"
                x2="0"
                y2="0"
                stroke={activeOrganHasClash ? '#FB7185' : '#EFB11D'}
                strokeWidth="1.75"
                strokeDasharray="4 3"
              />
              <circle
                ref={leaderHaloRef}
                cx="0"
                cy="0"
                r="10"
                fill="none"
                stroke={activeOrganHasClash ? '#FB7185' : '#EFB11D'}
                strokeWidth="1.5"
                opacity="0.65"
              />
              <circle
                ref={leaderDotRef}
                cx="0"
                cy="0"
                r="4"
                fill={activeOrganHasClash ? '#FB7185' : '#EFB11D'}
              />
            </svg>

            <div
              ref={leaderBoxRef}
              data-testid="organ-leader-callout"
              className="pointer-events-none absolute top-3 right-3 z-10 px-3 py-2 rounded-xl bg-[#16181E]/92 border border-[#3B4254] text-right shadow-md transition-opacity duration-150"
              style={{ opacity: 0 }}
            >
              <p className="text-xs font-bold text-white leading-none">
                {ORGAN_LABELS[activeOrganForLabel]}
              </p>
              <p className="mt-1 font-mono text-[11px] tabular-nums text-[#EFB11D]">
                Relative load: {selectedSnapshot.stressLoad}%
              </p>
            </div>
          </>
        )}

        {/* Progressive GLB Loading Overlay */}
        {!isLoaded && !loadError && !webglUnavailable && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#16181E]/92 p-6 text-center">
            <p className="font-editorial text-lg font-semibold text-white">
              Loading 3D Medical Atlas
            </p>
            <p className="text-xs text-[#C4CBD6] mt-1">{loadProgress.currentLabel}</p>
            <div className="mt-4 w-56 h-1.5 rounded-full bg-[#2A2E38] overflow-hidden">
              <div
                className="h-full bg-[#E43D12] transition-all duration-200"
                style={{ width: `${Math.max(8, loadProgress.percent)}%` }}
              />
            </div>
            <p className="mt-2 font-mono text-[11px] tabular-nums text-[#AEB6C4]">
              {loadProgress.loadedFiles}/{loadProgress.totalFiles} anatomical layers ({loadProgress.percent}%)
            </p>
          </div>
        )}

        {/* Graceful Fallback if WebGL or 3D Meshes Fail */}
        {(webglUnavailable || loadError || contextLost) && (
          <div
            data-testid="atlas-webgl-fallback"
            className="absolute inset-0 z-20 flex flex-col justify-center bg-[#16181E] p-6 overflow-y-auto"
          >
            <div className="max-w-md mx-auto w-full text-center space-y-4">
              <div>
                <p className="font-editorial text-lg font-bold text-white">
                  2D Organ Load Summary
                </p>
                <p className="text-xs text-[#C4CBD6] mt-1">
                  {loadError
                    ? '3D anatomy meshes could not load right now.'
                    : contextLost
                    ? 'WebGL context was paused by your browser.'
                    : 'WebGL 3D rendering is unavailable on this device.'}{' '}
                  All organ load estimates remain interactive below.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-left">
                {ORGAN_ORDER.map((oid) => {
                  const snap = organState?.[oid] ?? { therapeuticLoad: 0, stressLoad: 0, activeDrugs: [] };
                  const isSel = selectedOrgan === oid;
                  return (
                    <button
                      key={oid}
                      type="button"
                      onClick={() => onSelectOrgan(oid, true)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-[#892243] border-[#FFA2B6] text-white'
                          : 'bg-[#1F242E] border-[#313847] text-[#E5E9F0] hover:border-[#64748B]'
                      }`}
                    >
                      <p className="text-xs font-bold">{ORGAN_LABELS[oid]}</p>
                      <p className="font-mono text-[11px] tabular-nums text-[#EFB11D] mt-0.5">
                        Load {snap.stressLoad}% · Effect {snap.therapeuticLoad}%
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Selected Organ Telemetry Ribbon (always synced with selectedOrgan, never stale) */}
      {!compactGuideMode && (
        <div
          data-testid="closeup-organ-hud"
          className="shrink-0 px-4 py-2.5 bg-[#222631] border-t border-[#323847] flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="min-w-0">
            <p className="font-editorial text-sm font-semibold text-white">
              {ORGAN_LABELS[activeOrganForLabel]} — Live Model Activity
              <span className="ml-2 font-mono text-[11px] font-normal text-[#D6DCE6] tabular-nums">
                Effect {selectedSnapshot.therapeuticLoad}% · Relative load {selectedSnapshot.stressLoad}%
              </span>
            </p>
            <p className="text-[11px] text-[#D6DCE6] truncate mt-0.5">
              {selectedSnapshot.activeDrugs.length > 0
                ? selectedSnapshot.activeDrugs
                    .map((d) => `${d.drug}: ${d.pathway} (${d.intensity}%)`)
                    .join('  |  ')
                : 'No active medication binding in this organ at this hour.'}
            </p>
          </div>
          {activeOrganHasClash && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#FB7185] shrink-0">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              Active Organ Clash
            </span>
          )}
        </div>
      )}

      {/* Integrated Bottom Studio Controls Bar */}
      {!compactGuideMode && (
        <div className="shrink-0 px-3.5 py-2.5 bg-[#1B1E26] border-t border-[#2B303D] flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Anatomical Layer Toggles */}
            <div className="flex items-center flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className={`min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                  autoRotate && !zoomedOrgan
                    ? 'bg-[#2E3444] text-[#EFB11D] border border-[#EFB11D]/40'
                    : 'bg-[#14171D] text-[#C4CBD6] border border-[#2B303D] hover:text-white'
                }`}
                title="Toggle 360° turntable rotation"
              >
                <Orbit className="w-3.5 h-3.5" aria-hidden="true" />
                Spin
              </button>
              <button
                type="button"
                onClick={() => setShowSkin((v) => !v)}
                className={`min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                  showSkin
                    ? 'bg-[#2E3444] text-[#F5DFD3] border border-[#3E465B]'
                    : 'bg-[#14171D] text-[#AEB6C4] border border-[#2B303D] hover:text-white'
                }`}
                title="Toggle smooth translucent adult body surface"
              >
                {showSkin ? <Eye className="w-3.5 h-3.5" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
                Skin
              </button>
              <button
                type="button"
                onClick={() => setShowSkeleton((v) => !v)}
                className={`min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                  showSkeleton
                    ? 'bg-[#2E3444] text-[#EAE2D1] border border-[#3E465B]'
                    : 'bg-[#14171D] text-[#AEB6C4] border border-[#2B303D] hover:text-white'
                }`}
                title="Toggle adult human skeleton, skull & ribcage"
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                Bones
              </button>
              <button
                type="button"
                onClick={() => setShowVessels((v) => !v)}
                className={`min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                  showVessels
                    ? 'bg-[#2E3444] text-[#93C5FD] border border-[#3E465B]'
                    : 'bg-[#14171D] text-[#AEB6C4] border border-[#2B303D] hover:text-white'
                }`}
                title="Toggle anatomically placed arteries and veins"
              >
                <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                Vessels
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setDockCollapsed((v) => !v)}
                className="min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#14171D] border border-[#2B303D] text-[11px] font-mono text-[#C4CBD6] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    Organ Shortcuts
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    Hide Shortcuts
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onResetZoom}
                className="min-h-[40px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14171D] border border-[#2B303D] text-[11px] font-mono text-[#C4CBD6] hover:text-white hover:bg-[#2C313E] transition-colors cursor-pointer whitespace-nowrap"
                title="Reset 3D camera to full body view"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            </div>
          </div>

          {/* Quick Organ Camera Focus Strip */}
          {!dockCollapsed && (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-1.5 border-t border-[#262B37]">
              <button
                type="button"
                onClick={onResetZoom}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !zoomedOrgan
                    ? 'bg-[#C8300B] text-white'
                    : 'text-[#D6DCE6] hover:bg-[#2C313E] hover:text-white'
                }`}
              >
                Full Body
              </button>
              {ORGAN_ORDER.map((oid) => {
                const snap = organState?.[oid];
                const isActive = selectedOrgan === oid;
                const isDanger =
                  activeCollisions.some((c) => c.organ === oid) || (snap?.stressLoad ?? 0) >= 60;
                return (
                  <button
                    key={oid}
                    type="button"
                    data-testid={`organ-btn-${oid}`}
                    onClick={() => onSelectOrgan(oid, true)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#C8300B] text-white font-semibold'
                        : isDanger
                        ? 'bg-[#4A1C24] text-[#FFA2B6] hover:bg-[#5E232E]'
                        : 'text-[#D6DCE6] hover:bg-[#2C313E] hover:text-white'
                    }`}
                  >
                    {ORGAN_LABELS[oid]}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
