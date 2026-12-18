import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  computePointerRepulsion,
  computeRevolvingOrbitPoint,
  stepSpinMomentum,
  stepSpring,
  stepTabletSequence,
  type SpinMomentumState,
  type SpringState,
  type TabletSequenceState,
} from '../utils/heroTabletPhysics';
import {
  buildSoftboxStudioEnvironment,
  createBiconvexTabletHalfGeometry,
  createTabletStampTextures,
} from './hero3d/tabletGeometry';

interface StarterHero3DProps {
  split: boolean;
  onToggleSplit?: () => void;
  children?: React.ReactNode;
}

interface DepthPillSeed {
  id: string;
  layer: 'back' | 'front';
  baseX: number; // % from center (-42..42)
  baseY: number; // % from center (-32..32)
  size: number; // px
  blurPx: number;
  baseRot: number;
  rotSpeed: number;
  bobAmpX: number;
  bobAmpY: number;
  bobFreq: number;
  phase: number;
  palette: 'rose' | 'ivory' | 'vermilion' | 'marigold' | 'raspberry';
}

// Reduced, clean ambient pills positioned safely outside the central tablet silhouette
const BACK_PILLS: DepthPillSeed[] = [
  { id: 'b1', layer: 'back', baseX: -34, baseY: -18, size: 32, blurPx: 0.5, baseRot: -24, rotSpeed: 8, bobAmpX: 1.2, bobAmpY: 1.6, bobFreq: 0.68, phase: 0.3, palette: 'ivory' },
  { id: 'b2', layer: 'back', baseX: -26, baseY: 17, size: 30, blurPx: 0.6, baseRot: 36, rotSpeed: -8, bobAmpX: 1.3, bobAmpY: 1.5, bobFreq: 0.62, phase: 1.4, palette: 'rose' },
  { id: 'b3', layer: 'back', baseX: 25, baseY: -19, size: 29, blurPx: 0.7, baseRot: -34, rotSpeed: -9, bobAmpX: 1.2, bobAmpY: 1.6, bobFreq: 0.72, phase: 2.8, palette: 'marigold' },
  { id: 'b4', layer: 'back', baseX: 33, baseY: 15, size: 31, blurPx: 0.6, baseRot: 44, rotSpeed: 7, bobAmpX: 1.3, bobAmpY: 1.5, bobFreq: 0.66, phase: 4.1, palette: 'raspberry' },
];

const FRONT_BOKEH_PILLS: DepthPillSeed[] = [
  { id: 'f1', layer: 'front', baseX: -35, baseY: 14, size: 44, blurPx: 2.8, baseRot: -26, rotSpeed: -9, bobAmpX: 1.5, bobAmpY: 1.8, bobFreq: 0.56, phase: 0.8, palette: 'rose' },
  { id: 'f2', layer: 'front', baseX: 36, baseY: -14, size: 46, blurPx: 3.1, baseRot: 28, rotSpeed: 8, bobAmpX: 1.6, bobAmpY: 1.7, bobFreq: 0.54, phase: 2.2, palette: 'ivory' },
];

const ALL_DEPTH_PILLS = [...BACK_PILLS, ...FRONT_BOKEH_PILLS];

const PILL_GRADIENTS: Record<
  DepthPillSeed['palette'],
  { grad: string; score: string; rim: string }
> = {
  rose: {
    grad: 'radial-gradient(circle at 30% 24%, #f79ab4 0%, #c43c64 46%, #7d1937 100%)',
    score: 'rgba(65, 11, 29, 0.42)',
    rim: 'rgba(255, 224, 234, 0.55)',
  },
  ivory: {
    grad: 'radial-gradient(circle at 30% 24%, #ffffff 0%, #f6f1e4 56%, #cfc5b1 100%)',
    score: 'rgba(122, 107, 92, 0.34)',
    rim: 'rgba(255, 255, 255, 0.85)',
  },
  vermilion: {
    grad: 'radial-gradient(circle at 30% 24%, #ff9b7a 0%, #e43d12 48%, #962205 100%)',
    score: 'rgba(84, 15, 2, 0.40)',
    rim: 'rgba(255, 220, 204, 0.52)',
  },
  marigold: {
    grad: 'radial-gradient(circle at 30% 24%, #fff1b8 0%, #efb11d 50%, #a86f07 100%)',
    score: 'rgba(92, 56, 2, 0.38)',
    rim: 'rgba(255, 248, 214, 0.68)',
  },
  raspberry: {
    grad: 'radial-gradient(circle at 30% 24%, #dc7196 0%, #892243 48%, #4d0d22 100%)',
    score: 'rgba(38, 4, 15, 0.48)',
    rim: 'rgba(255, 200, 219, 0.48)',
  },
};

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

function GlossyDepthPill({
  seed,
  elRef,
}: {
  seed: DepthPillSeed;
  elRef: (el: HTMLDivElement | null) => void;
}) {
  const styleCfg = PILL_GRADIENTS[seed.palette];
  return (
    <div
      ref={elRef}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 will-change-transform"
      style={{
        width: `${seed.size}px`,
        height: `${seed.size}px`,
        marginLeft: `${-seed.size / 2}px`,
        marginTop: `${-seed.size / 2}px`,
        filter: seed.blurPx > 0 ? `blur(${seed.blurPx}px)` : undefined,
        opacity: seed.layer === 'back' ? 0.86 : 0.9,
      }}
    >
      <div
        className="relative w-full h-full rounded-full"
        style={{
          background: styleCfg.grad,
          boxShadow: `inset 0 1.5px 2px ${styleCfg.rim}`,
        }}
      >
        <span
          className="absolute top-[12%] left-[18%] w-[46%] h-[24%] rounded-full -rotate-25"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.82) 0%, rgba(255,255,255,0.0) 100%)',
          }}
        />
        <span
          className="absolute left-[18%] right-[18%] top-1/2 h-[2px] -translate-y-1/2 rounded-full"
          style={{
            background: styleCfg.score,
            boxShadow: `0 1px 0 ${styleCfg.rim}`,
          }}
        />
      </div>
    </div>
  );
}

/**
 * Interactive 4-Layer Glossy 3D Medicine Tablet Showcase:
 * - Click-only open & close: clicking the tablet opens it and launches tiny sculpted meds from inside
 *   all the way outside the screen; clicking again holds the tablet open while all tiny meds fly back
 *   inside the tablet before the two halves snap shut.
 * - Drag to spin with smooth angular momentum; gentle idle tilt toward cursor; nearby small pills drift
 *   away from the pointer while strictly excluded from ever passing through the central tablet.
 */
export function StarterHero3D({ split, onToggleSplit, children }: StarterHero3DProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const depthPillRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [contextLost, setContextLost] = useState(false);

  const splitPropRef = useRef(split);
  splitPropRef.current = split;

  const onToggleSplitRef = useRef(onToggleSplit);
  onToggleSplitRef.current = onToggleSplit;

  useEffect(() => {
    const stageEl = stageRef.current;
    const container = canvasMountRef.current;
    if (!stageEl || !container) return;

    if (!hasWebGLSupport()) {
      setContextLost(true);
      return;
    }

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(300, container.clientHeight);

    const scene = new THREE.Scene();
    const computeCompensatedFov = (canvasH: number, camZ: number) => {
      const refWorldH = 3.125;
      const refPxH = 470;
      const worldH = refWorldH * (canvasH / refPxH);
      return THREE.MathUtils.clamp(
        THREE.MathUtils.radToDeg(2 * Math.atan(worldH / (2 * camZ))),
        26,
        66
      );
    };
    const initialCamZ = width < 560 ? 6.6 : 5.45;
    const camera = new THREE.PerspectiveCamera(
      computeCompensatedFov(height, initialCamZ),
      width / height,
      0.1,
      45
    );
    camera.position.set(0, 0.18, initialCamZ);
    camera.lookAt(0, 0, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Custom high-contrast softbox studio environment for crisp clearcoat reflections on hardware GPUs.
    // On software WebGL (e.g. headless SwiftShader), directional + hemisphere studio lights keep startup instant.
    const envTex = isSoftwareGl ? null : buildSoftboxStudioEnvironment(renderer);
    if (envTex) {
      scene.environment = envTex;
      scene.environmentIntensity = 1.18;
    }

    // Clean studio product-photography lighting (no seam glow, no floor shadow)
    const hemi = new THREE.HemisphereLight(0xfffaf2, 0xcab8b0, 0.74);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
    keyLight.position.set(3.4, 5.4, 4.8);
    scene.add(keyLight);

    const coolRim = new THREE.DirectionalLight(0xedf4ff, 1.35);
    coolRim.position.set(4.5, 2.2, -3.6);
    scene.add(coolRim);

    const roseBackRim = new THREE.DirectionalLight(0xe86b8b, 1.15);
    roseBackRim.position.set(-4.2, 1.8, -3.4);
    scene.add(roseBackRim);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topSoftbox = new THREE.RectAreaLight(0xfffdf8, 3.2, 4.4, 2.2);
      topSoftbox.position.set(-0.4, 3.2, 2.6);
      topSoftbox.lookAt(0, 0, 0);
      scene.add(topSoftbox);

      const sideSoftbox = new THREE.RectAreaLight(0xffeef4, 2.0, 2.0, 4.0);
      sideSoftbox.position.set(-3.4, 0.8, 2.4);
      sideSoftbox.lookAt(0, 0, 0);
      scene.add(sideSoftbox);
    }

    const disposablesGeo: THREE.BufferGeometry[] = [];
    const disposablesMat: THREE.Material[] = [];
    const disposablesTex: THREE.Texture[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposablesGeo.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposablesMat.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      disposablesTex.push(t);
      return t;
    };

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // Procedural debossed pharmaceutical stamp textures: Stamped "A" on Rose half, Stamped "+" on Ivory half
    const roseTextures = createTabletStampTextures('A', '#cf3f68', '#781736', maxAniso);
    trackTex(roseTextures.map);
    trackTex(roseTextures.bumpMap);
    trackTex(roseTextures.roughnessMap);

    const ivoryTextures = createTabletStampTextures('plus', '#fdfbf4', '#bfb39f', maxAniso);
    trackTex(ivoryTextures.map);
    trackTex(ivoryTextures.bumpMap);
    trackTex(ivoryTextures.roughnessMap);

    // High-gloss pharmaceutical clearcoat materials
    const blushCoatMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: roseTextures.map,
        bumpMap: roseTextures.bumpMap,
        bumpScale: 0.056,
        roughnessMap: roseTextures.roughnessMap,
        roughness: 0.46,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.036,
        ior: 1.58,
        reflectivity: 0.98,
        envMapIntensity: 1.72,
        sheen: 0.16,
        sheenColor: new THREE.Color(0xffb5ca),
        sheenRoughness: 0.42,
      })
    );

    const ivoryCoatMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: ivoryTextures.map,
        bumpMap: ivoryTextures.bumpMap,
        bumpScale: 0.048,
        roughnessMap: ivoryTextures.roughnessMap,
        roughness: 0.42,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.034,
        ior: 1.58,
        reflectivity: 0.99,
        envMapIntensity: 1.76,
      })
    );

    // Clean matte pressed-powder pharmaceutical inner core (zero glow!)
    const innerCoreMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf4ece0,
        roughness: 0.78,
        metalness: 0.0,
        clearcoat: 0.04,
      })
    );

    const miniGlossPalette = {
      rose: trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xcf3f68,
          roughness: 0.16,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.045,
          ior: 1.56,
          envMapIntensity: 1.55,
        })
      ),
      ivory: trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xfcf9f2,
          roughness: 0.14,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          ior: 1.56,
          envMapIntensity: 1.6,
        })
      ),
      vermilion: trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xe43d12,
          roughness: 0.15,
          metalness: 0.02,
          clearcoat: 1.0,
          clearcoatRoughness: 0.045,
          ior: 1.55,
          envMapIntensity: 1.5,
        })
      ),
      marigold: trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xf2b522,
          roughness: 0.18,
          metalness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          ior: 1.56,
          envMapIntensity: 1.55,
        })
      ),
      raspberry: trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x892243,
          roughness: 0.16,
          metalness: 0.02,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          ior: 1.55,
          envMapIntensity: 1.5,
        })
      ),
    };

    const miniScoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5d1b2c,
        roughness: 0.55,
        metalness: 0.0,
      })
    );

    const root = new THREE.Group();
    scene.add(root);

    // =========================================================================
    // MAIN SCULPTED GLOSSY BICONVEX 3D TABLET (No glow, no floor shadow)
    // =========================================================================
    const tabletTiltGroup = new THREE.Group();
    root.add(tabletTiltGroup);

    const getResponsiveTabletScale = (w: number) => (w < 460 ? 0.36 : w < 640 ? 0.5 : 0.76);
    let currentTabletScale = getResponsiveTabletScale(width);

    const tabletSpinGroup = new THREE.Group();
    tabletSpinGroup.scale.setScalar(currentTabletScale);
    tabletTiltGroup.add(tabletSpinGroup);

    // Left Semicircle Half (Glossy Blush-Rose with Stamped "A")
    const leftHalfGroup = new THREE.Group();
    const leftMesh = new THREE.Mesh(
      trackGeo(createBiconvexTabletHalfGeometry('left', isSoftwareGl)),
      blushCoatMat
    );
    leftHalfGroup.add(leftMesh);

    const innerFaceGeo = trackGeo(new THREE.BoxGeometry(0.016, 1.46, 0.21));
    const leftInnerFace = new THREE.Mesh(innerFaceGeo, innerCoreMat);
    leftInnerFace.position.set(-0.022, 0, 0);
    leftHalfGroup.add(leftInnerFace);
    tabletSpinGroup.add(leftHalfGroup);

    // Right Semicircle Half (Glossy Pearl-Ivory with Stamped "+")
    const rightHalfGroup = new THREE.Group();
    const rightMesh = new THREE.Mesh(
      trackGeo(createBiconvexTabletHalfGeometry('right', isSoftwareGl)),
      ivoryCoatMat
    );
    rightHalfGroup.add(rightMesh);

    const rightInnerFace = new THREE.Mesh(innerFaceGeo, innerCoreMat);
    rightInnerFace.position.set(0.022, 0, 0);
    rightHalfGroup.add(rightInnerFace);
    tabletSpinGroup.add(rightHalfGroup);

    // Invisible simplified raycast hit sphere for click-to-open & drag-to-spin detection
    const hitSphere = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(1.18, 12, 10)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    tabletSpinGroup.add(hitSphere);

    // Shared rounded-bevel glossy mini-tablet geometry
    const miniShape = new THREE.Shape();
    miniShape.absarc(0, 0, 0.068, 0, Math.PI * 2, false);
    const miniDiscGeo = trackGeo(
      new THREE.ExtrudeGeometry(miniShape, {
        depth: 0.028,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.012,
        bevelSegments: isSoftwareGl ? 3 : 6,
        curveSegments: isSoftwareGl ? 14 : 22,
      })
    );
    miniDiscGeo.translate(0, 0, -0.014);
    miniDiscGeo.computeVertexNormals();
    const miniScoreGeo = trackGeo(new THREE.BoxGeometry(0.112, 0.008, 0.006));

    const buildMiniTabletMesh = (mat: THREE.Material, scale: number) => {
      const g = new THREE.Group();
      const disc = new THREE.Mesh(miniDiscGeo, mat);
      const scoreFront = new THREE.Mesh(miniScoreGeo, miniScoreMat);
      scoreFront.position.z = 0.029;
      const scoreBack = new THREE.Mesh(miniScoreGeo, miniScoreMat);
      scoreBack.position.z = -0.029;
      g.add(disc, scoreFront, scoreBack);
      g.scale.setScalar(scale);
      return g;
    };

    // =========================================================================
    // 14 TINY INNER MEDS: Emerge from inside the open tablet -> fly OUTSIDE the screen
    // -> fly back inside the tablet BEFORE the two halves close!
    // =========================================================================
    interface InnerBurstPill {
      group: THREE.Group;
      angle: number;
      zArc: number;
      zEnd: number;
      stagger: number;
      baseScale: number;
      rotSpeedX: number;
      rotSpeedY: number;
      rotSpeedZ: number;
    }

    const burstPaletteOrder: THREE.Material[] = [
      miniGlossPalette.rose,
      miniGlossPalette.ivory,
      miniGlossPalette.marigold,
      miniGlossPalette.vermilion,
      miniGlossPalette.raspberry,
    ];

    const innerBurstPills: InnerBurstPill[] = [];
    const BURST_COUNT = 14;
    for (let i = 0; i < BURST_COUNT; i++) {
      const mat = burstPaletteOrder[i % burstPaletteOrder.length];
      const baseScale = 0.78 + (i % 4) * 0.14;
      const group = buildMiniTabletMesh(mat, 0.001);
      group.visible = false;
      root.add(group);

      // Evenly distributed 360° escape rays covering top, bottom, left, right & diagonals
      const angle = (i / BURST_COUNT) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.11);
      // Forward arch out of the center seam so tiny meds cleanly clear both parted halves
      const zArc = i % 3 === 0 ? -0.45 : 0.72 + (i % 3) * 0.18;
      const zEnd = i % 3 === 0 ? -0.65 : 0.95 + (i % 2) * 0.45;

      innerBurstPills.push({
        group,
        angle,
        zArc,
        zEnd,
        stagger: (i % 7) * 0.036,
        baseScale,
        rotSpeedX: (i % 2 === 0 ? 1 : -1) * (3.2 + (i % 3) * 1.1),
        rotSpeedY: (i % 3 === 0 ? -1 : 1) * (2.8 + (i % 4) * 0.9),
        rotSpeedZ: (i % 2 === 0 ? 1 : -1) * 2.1,
      });
    }

    // =========================================================================
    // 5 GLOSSY 3D MEDS REVOLVING AROUND THE TABLET (Strict 3D clearance — zero clipping!)
    // =========================================================================
    interface RevolvingPill3D {
      group: THREE.Group;
      orbitRadius: number;
      speed: number;
      phase: number;
      tiltX: number;
      tiltZ: number;
      repelX: number;
      repelY: number;
      rotSpeedX: number;
      rotSpeedY: number;
    }

    const revolvingConfigs: Array<{
      mat: THREE.Material;
      orbitRadius: number;
      speed: number;
      phase: number;
      tiltX: number;
      tiltZ: number;
      scale: number;
    }> = [
      { mat: miniGlossPalette.vermilion, orbitRadius: 1.04, speed: 0.58, phase: 0.35, tiltX: 0.28, tiltZ: 0.12, scale: 0.92 },
      { mat: miniGlossPalette.ivory, orbitRadius: 1.10, speed: -0.52, phase: 1.85, tiltX: -0.35, tiltZ: 0.72, scale: 0.90 },
      { mat: miniGlossPalette.marigold, orbitRadius: 1.07, speed: 0.55, phase: 3.40, tiltX: 0.38, tiltZ: -0.78, scale: 0.88 },
      { mat: miniGlossPalette.rose, orbitRadius: 1.14, speed: -0.49, phase: 4.85, tiltX: 0.24, tiltZ: 1.36, scale: 0.91 },
      { mat: miniGlossPalette.raspberry, orbitRadius: 1.18, speed: 0.46, phase: 2.55, tiltX: -0.58, tiltZ: -0.32, scale: 0.86 },
    ];

    const revolvingPills3D: RevolvingPill3D[] = revolvingConfigs.map((cfg, idx) => {
      const g = buildMiniTabletMesh(cfg.mat, cfg.scale);
      root.add(g);
      const dirSignX = idx % 2 === 0 ? 1 : -1;
      const dirSignY = idx % 3 === 0 ? -1 : 1;
      return {
        group: g,
        orbitRadius: cfg.orbitRadius,
        speed: cfg.speed,
        phase: cfg.phase,
        tiltX: cfg.tiltX,
        tiltZ: cfg.tiltZ,
        repelX: 0,
        repelY: 0,
        rotSpeedX: dirSignX * (0.78 + idx * 0.18),
        rotSpeedY: dirSignY * (0.64 + idx * 0.16),
      };
    });

    // Repulsion offset state for each back & front DOM depth pill
    const depthOffsets: Record<string, { rx: number; ry: number }> = {};
    for (const p of ALL_DEPTH_PILLS) {
      depthOffsets[p.id] = { rx: 0, ry: 0 };
    }

    // =========================================================================
    // INTERACTION STATE: CLICK-ONLY OPEN/CLOSE, DRAG MOMENTUM, IDLE CURSOR TILT
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(0, 0);
    const pointerWorld = new THREE.Vector3(0, 0, 0);
    const rayPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

    let pointerInsideStage = false;
    let isHoveringTablet = false;
    let pointerDownOnTablet = false;
    let isHolding = false;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastDragX = 0;
    let lastDragY = 0;
    let lastMoveTime = performance.now();
    let pointerPctX = 0;
    let pointerPctY = 0;

    let spinState: SpinMomentumState = {
      rotX: 0.16,
      rotY: -0.22,
      velX: 0,
      velY: 0.3,
    };
    let sequenceState: TabletSequenceState = {
      phase: splitPropRef.current ? 'open' : 'closed',
      splitTarget: splitPropRef.current ? 1 : 0,
      burstProgress: splitPropRef.current ? 1 : 0,
    };
    let splitSpring: SpringState = { value: splitPropRef.current ? 1 : 0, velocity: 0 };
    let idleTiltX = 0;
    let idleTiltY = 0;

    const updatePointerCoords = (clientX: number, clientY: number) => {
      const stageRect = stageEl.getBoundingClientRect();
      if (stageRect.width > 0 && stageRect.height > 0) {
        pointerPctX = ((clientX - stageRect.left) / stageRect.width - 0.5) * 100;
        pointerPctY = ((clientY - stageRect.top) / stageRect.height - 0.5) * 100;
      }

      const canvasRect = renderer.domElement.getBoundingClientRect();
      if (canvasRect.width > 0 && canvasRect.height > 0) {
        pointerNdc.x = ((clientX - canvasRect.left) / canvasRect.width) * 2 - 1;
        pointerNdc.y = -((clientY - canvasRect.top) / canvasRect.height) * 2 + 1;

        raycaster.setFromCamera(pointerNdc, camera);
        raycaster.ray.intersectPlane(rayPlane, pointerWorld);

        const hits = raycaster.intersectObject(hitSphere, false);
        isHoveringTablet = hits.length > 0;
        stageEl.style.cursor = isDragging
          ? 'grabbing'
          : isHoveringTablet
          ? 'pointer'
          : 'default';
      }
    };

    const onStagePointerMove = (e: PointerEvent) => {
      pointerInsideStage = true;
      const now = performance.now();
      const dt = Math.max(0.004, (now - lastMoveTime) / 1000);
      lastMoveTime = now;

      if (isHolding) {
        const dx = e.clientX - lastDragX;
        const dy = e.clientY - lastDragY;
        const totalDist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
        if (totalDist >= 7) {
          isDragging = true;
        }
        if (isDragging) {
          const deltaYaw = dx * 0.0115;
          const deltaPitch = dy * 0.0095;
          spinState.rotY += deltaYaw;
          spinState.rotX = THREE.MathUtils.clamp(spinState.rotX + deltaPitch, -1.18, 1.18);
          spinState.velY = THREE.MathUtils.clamp(deltaYaw / dt, -14, 14);
          spinState.velX = THREE.MathUtils.clamp(deltaPitch / dt, -10, 10);
        }
        lastDragX = e.clientX;
        lastDragY = e.clientY;
      }

      updatePointerCoords(e.clientX, e.clientY);
    };

    const onStagePointerDown = (e: PointerEvent) => {
      pointerInsideStage = true;
      updatePointerCoords(e.clientX, e.clientY);
      isHolding = true;
      pointerDownOnTablet = isHoveringTablet;
      isDragging = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      lastMoveTime = performance.now();
      if (isHoveringTablet) {
        stageEl.style.cursor = 'grabbing';
      }
      try {
        stageEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic pointer events
      }
    };

    const onStagePointerUp = (e: PointerEvent) => {
      if (!isHolding) return;
      const moved = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
      updatePointerCoords(e.clientX, e.clientY);
      const wasClickOnTablet = !isDragging && moved < 7 && (pointerDownOnTablet || isHoveringTablet);

      isHolding = false;
      pointerDownOnTablet = false;
      isDragging = false;

      if (wasClickOnTablet) {
        if (onToggleSplitRef.current) {
          onToggleSplitRef.current();
        } else {
          splitPropRef.current = !splitPropRef.current;
        }
      }

      stageEl.style.cursor = isHoveringTablet ? 'pointer' : 'default';
      try {
        stageEl.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    const onStagePointerLeave = () => {
      pointerInsideStage = false;
      if (!isHolding) {
        isHoveringTablet = false;
        stageEl.style.cursor = 'default';
      }
    };

    stageEl.addEventListener('pointermove', onStagePointerMove);
    stageEl.addEventListener('pointerdown', onStagePointerDown);
    stageEl.addEventListener('pointerup', onStagePointerUp);
    stageEl.addEventListener('pointercancel', onStagePointerUp);
    stageEl.addEventListener('pointerleave', onStagePointerLeave);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(300, Math.floor(entry.contentRect.width));
      const h = Math.max(300, Math.floor(entry.contentRect.height));
      const camZ = w < 560 ? 6.6 : 5.45;
      currentTabletScale = getResponsiveTabletScale(w);
      tabletSpinGroup.scale.setScalar(currentTabletScale);
      camera.aspect = w / h;
      camera.position.z = camZ;
      camera.fov = computeCompensatedFov(h, camZ);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastFrameMs = performance.now();
    const startMs = lastFrameMs;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
      lastFrameMs = now;
      const elapsed = (now - startMs) / 1000;
      const simDt = isSoftwareGl ? 0.045 : rawDt;

      // 1. Click-only open/recall/close state machine:
      //    - Open: halves split first, then tiny meds launch out past the screen edges
      //    - Close: halves WAIT OPEN while all tiny meds fly back INSIDE the tablet, then close!
      sequenceState = stepTabletSequence(
        sequenceState,
        splitPropRef.current,
        Math.max(0, splitSpring.value),
        simDt,
        1.25,
        1.35
      );

      // 2. Smooth elastic spring for the two glossy tablet halves
      const openingHalves = sequenceState.splitTarget > 0.5;
      splitSpring = stepSpring(
        splitSpring,
        sequenceState.splitTarget,
        openingHalves ? 155 : 175,
        openingHalves ? 15.0 : 16.5,
        simDt
      );
      const s = Math.max(0, splitSpring.value);
      const sClamped = Math.min(1.18, s);

      // 3. Advance drag spin momentum
      if (!isDragging) {
        spinState = stepSpinMomentum(spinState, 2.85, rawDt);
        if (Math.abs(spinState.velY) < 0.05 && !isHoveringTablet) {
          spinState.rotY += Math.sin(elapsed * 0.65) * 0.06 * rawDt;
        }
      }

      // 4. Gentle idle cursor tilt (no hover split!)
      const targetTiltY = pointerInsideStage && !isDragging ? pointerNdc.x * 0.24 : 0;
      const targetTiltX = pointerInsideStage && !isDragging ? -pointerNdc.y * 0.18 : 0;
      idleTiltY = THREE.MathUtils.damp(idleTiltY, targetTiltY, 5.5, rawDt);
      idleTiltX = THREE.MathUtils.damp(idleTiltX, targetTiltX, 5.5, rawDt);

      const bob = Math.sin(elapsed * 1.45) * 0.05;
      tabletTiltGroup.position.y = bob;
      tabletTiltGroup.rotation.set(idleTiltX, idleTiltY, 0.13);
      tabletSpinGroup.rotation.set(spinState.rotX, spinState.rotY, 0);

      // 5. Split the two glossy halves cleanly along the pressed center seam
      const sep = sClamped * 0.46;
      leftHalfGroup.position.x = -sep;
      leftHalfGroup.rotation.z = sClamped * 0.14;
      leftHalfGroup.rotation.y = -sClamped * 0.12;

      rightHalfGroup.position.x = sep;
      rightHalfGroup.rotation.z = -sClamped * 0.14;
      rightHalfGroup.rotation.y = sClamped * 0.12;

      // 6. Animate the 14 tiny inner meds flying OUT past screen boundaries & returning INSIDE before close!
      const halfFrustumH =
        camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const halfFrustumW = halfFrustumH * camera.aspect;
      // Target distance well beyond viewport edges on both X and Y axes
      const offscreenRadiusX = halfFrustumW + 1.45;
      const offscreenRadiusY = halfFrustumH + 1.35;

      let visibleBurstCount = 0;
      const globalBurst = sequenceState.burstProgress;

      for (let i = 0; i < innerBurstPills.length; i++) {
        const bp = innerBurstPills[i];
        // Map global 0..1 progress onto each staggered pill's 0..1 flight window
        const span = 1 - bp.stagger;
        const localT = THREE.MathUtils.clamp((globalBurst - bp.stagger) / span, 0, 1);

        if (localT <= 0.008 || localT >= 0.996) {
          bp.group.visible = false;
          bp.group.scale.setScalar(0.001);
          continue;
        }

        bp.group.visible = true;
        visibleBurstCount++;

        // Smooth acceleration outward (and natural deceleration curving right back into the gap on return)
        const travel = Math.pow(localT, 1.32);
        const cosA = Math.cos(bp.angle);
        const sinA = Math.sin(bp.angle);

        // Compute elliptical escape distance so every ray clears the rectangular screen cleanly
        const rayDist =
          1 /
          Math.max(
            Math.abs(cosA) / offscreenRadiusX,
            Math.abs(sinA) / offscreenRadiusY
          );

        // Gentle curved arc out through the open center seam (z pops out first so zero half-clipping!)
        const seamClearZ = Math.sin(Math.min(1, localT * 1.4) * Math.PI) * bp.zArc;
        const px = cosA * rayDist * travel;
        const py = bob + sinA * rayDist * travel;
        const pz = seamClearZ + bp.zEnd * travel;

        // Pop smoothly from 0 inside the tablet cavity -> full size in flight
        const scalePop = THREE.MathUtils.smoothstep(localT, 0.0, 0.16);
        bp.group.position.set(px, py, pz);
        bp.group.scale.setScalar(Math.max(0.001, bp.baseScale * scalePop));
        bp.group.rotation.set(
          localT * bp.rotSpeedX + bp.angle,
          localT * bp.rotSpeedY + elapsed * 0.4,
          localT * bp.rotSpeedZ
        );
      }

      // 7. 5 Glossy 3D Meds Revolving Closely Around the Central Tablet on Distinct Planes (ZERO clipping!)
      const scaleRatio = currentTabletScale / 0.76;
      const tabletExclusionR = 0.96 * scaleRatio + sep * 0.96;
      let minOrbitClearance = Infinity;
      for (let i = 0; i < revolvingPills3D.length; i++) {
        const p = revolvingPills3D[i];
        const ang = elapsed * p.speed + p.phase;
        const dynamicRadius = p.orbitRadius * scaleRatio + sep * 0.92;

        // Compute base orbital position to evaluate pointer repulsion
        const basePos = computeRevolvingOrbitPoint({
          orbitRadius: dynamicRadius,
          angle: ang,
          tiltX: p.tiltX,
          tiltZ: p.tiltZ,
          tabletCenterY: bob,
          repelX: 0,
          repelY: 0,
          exclusionRadius: tabletExclusionR,
        });

        const rep = computePointerRepulsion(
          basePos.x,
          basePos.y,
          pointerWorld.x,
          pointerWorld.y,
          pointerInsideStage,
          1.45,
          0.62
        );
        p.repelX = THREE.MathUtils.damp(p.repelX, rep.dx, 6.0, rawDt);
        p.repelY = THREE.MathUtils.damp(p.repelY, rep.dy, 6.0, rawDt);

        const safePos = computeRevolvingOrbitPoint({
          orbitRadius: dynamicRadius,
          angle: ang,
          tiltX: p.tiltX,
          tiltZ: p.tiltZ,
          tabletCenterY: bob,
          repelX: p.repelX,
          repelY: p.repelY,
          exclusionRadius: tabletExclusionR,
        });

        const dist3D = Math.hypot(safePos.x, safePos.y - bob, safePos.z);
        if (dist3D < minOrbitClearance) minOrbitClearance = dist3D;

        p.group.position.set(safePos.x, safePos.y, safePos.z);
        p.group.rotation.set(
          elapsed * p.rotSpeedX + p.phase,
          elapsed * p.rotSpeedY + p.phase * 0.5,
          ang * 0.35
        );
      }

      // 8. Reduced Back (behind ANTIDOTE letters) & Front (blurred close bokeh) depth layers
      //    Keep them strictly outside the central tablet region so nothing passes over/through the med!
      for (let i = 0; i < ALL_DEPTH_PILLS.length; i++) {
        const seed = ALL_DEPTH_PILLS[i];
        const el = depthPillRefs.current[seed.id];
        if (!el) continue;

        const driftX = Math.sin(elapsed * seed.bobFreq + seed.phase) * seed.bobAmpX;
        const driftY = Math.cos(elapsed * seed.bobFreq * 0.85 + seed.phase) * seed.bobAmpY;

        const parallaxMult = seed.layer === 'back' ? -1.1 : 2.1;
        const paraX = pointerInsideStage ? (pointerPctX / 50) * parallaxMult : 0;
        const paraY = pointerInsideStage ? (pointerPctY / 50) * parallaxMult : 0;

        const currX = seed.baseX + driftX + paraX;
        const currY = seed.baseY + driftY + paraY;

        const rep = computePointerRepulsion(
          currX,
          currY,
          pointerPctX,
          pointerPctY,
          pointerInsideStage,
          seed.layer === 'front' ? 24 : 20,
          seed.layer === 'front' ? 12 : 9
        );
        const off = depthOffsets[seed.id];
        off.rx = THREE.MathUtils.damp(off.rx, rep.dx, 6.0, rawDt);
        off.ry = THREE.MathUtils.damp(off.ry, rep.dy, 6.0, rawDt);

        let finalX = currX + off.rx;
        let finalY = currY + off.ry;

        // Enforce center exclusion zone around the 3D hero tablet
        const centerDist = Math.hypot(finalX, finalY);
        const minCenterPct = 24;
        if (centerDist < minCenterPct && centerDist > 0.001) {
          finalX = (finalX / centerDist) * minCenterPct;
          finalY = (finalY / centerDist) * minCenterPct;
        }

        const rotDeg = seed.baseRot + elapsed * seed.rotSpeed;
        el.style.transform = `translate3d(${finalX}cqw, ${finalY}cqh, 0) rotate(${rotDeg.toFixed(1)}deg)`;
      }

      // Expose clean state attributes for automated testing & accessibility
      const splitLabel = s > 0.25 ? 'split' : 'closed';
      if (stageEl) {
        stageEl.dataset.splitState = splitLabel;
        stageEl.dataset.sequencePhase = sequenceState.phase;
      }
      if (container) {
        container.dataset.splitState = splitLabel;
        container.dataset.sequencePhase = sequenceState.phase;
        container.dataset.burstProgress = globalBurst.toFixed(2);
        container.dataset.visibleBurstPills = String(visibleBurstCount);
        container.dataset.minOrbitClearance = Number.isFinite(minOrbitClearance)
          ? minOrbitClearance.toFixed(2)
          : '0.00';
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
      stageEl.removeEventListener('pointermove', onStagePointerMove);
      stageEl.removeEventListener('pointerdown', onStagePointerDown);
      stageEl.removeEventListener('pointerup', onStagePointerUp);
      stageEl.removeEventListener('pointercancel', onStagePointerUp);
      stageEl.removeEventListener('pointerleave', onStagePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
      disposablesTex.forEach((t) => t.dispose());
      envTex?.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={stageRef}
      data-testid="starter-hero-stage"
      data-split-state={split ? 'split' : 'closed'}
      data-sequence-phase={split ? 'open' : 'closed'}
      className="relative w-full h-full flex items-center justify-center overflow-visible touch-none select-none"
      style={{ containerType: 'size' }}
    >
      {/* DEPTH LAYER 0 (BEHIND ANTIDOTE LETTERS): Reduced glossy pills gliding behind outer letters */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        {BACK_PILLS.map((seed) => (
          <GlossyDepthPill
            key={seed.id}
            seed={seed}
            elRef={(el) => {
              depthPillRefs.current[seed.id] = el;
            }}
          />
        ))}
      </div>

      {/* DEPTH LAYER 1 (MIDDLE): Monumental ANTIDOTE Wordmark */}
      <div className="pointer-events-none select-none relative z-10 w-full flex items-center justify-center">
        {children}
      </div>

      {/* DEPTH LAYER 2 (HERO 3D TABLET + INNER BURST TINY MEDS + SAFE OUTER FLANK PILLS) */}
      <div className="pointer-events-none absolute -inset-x-10 -inset-y-40 z-20 flex items-center justify-center">
        {contextLost ? (
          <div className="w-full h-full flex items-center justify-center text-center p-6">
            <p className="font-editorial text-lg font-bold text-[#E43D12]">3D Tablet Paused</p>
          </div>
        ) : (
          <div
            ref={canvasMountRef}
            role="img"
            data-testid="starter-hero-3d"
            data-split-state={split ? 'split' : 'closed'}
            data-sequence-phase={split ? 'open' : 'closed'}
            data-burst-progress="0.00"
            data-visible-burst-pills="0"
            className="pointer-events-none w-full h-full select-none"
            aria-label="Interactive glossy 3D medicine tablet — click to open or close, drag to spin with momentum"
          />
        )}
      </div>

      {/* DEPTH LAYER 3 (CLOSEST FOREGROUND BOKEH): 2 subtle blurred outer foreground pills */}
      <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
        {FRONT_BOKEH_PILLS.map((seed) => (
          <GlossyDepthPill
            key={seed.id}
            seed={seed}
            elRef={(el) => {
              depthPillRefs.current[seed.id] = el;
            }}
          />
        ))}
      </div>
    </div>
  );
}
