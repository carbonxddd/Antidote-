import * as THREE from 'three';

/**
 * Sculpted biconvex semicircular pharmaceutical tablet half with smooth domed faces,
 * generous rounded shoulder bevels, and clean planar UVs across both faces for debossed marks.
 */
export function createBiconvexTabletHalfGeometry(
  side: 'left' | 'right',
  isSoftwareGl: boolean
): THREE.BufferGeometry {
  const radius = 0.88;
  const baseDepth = 0.19;
  const bevelThickness = 0.145;
  const bevelSize = 0.11;
  // Offset the 2D straight seam inward by bevelSize + small crease gap so the expanded bevels
  // meet cleanly at x = ±0.008 with ZERO mesh overlap and a natural sculpted pressed score line.
  const seamX = bevelSize + 0.008;
  const alpha = Math.acos(seamX / radius);
  const shape = new THREE.Shape();

  if (side === 'right') {
    shape.absarc(0, 0, radius, -alpha, alpha, false);
    shape.closePath();
  } else {
    shape.absarc(0, 0, radius, Math.PI - alpha, Math.PI + alpha, false);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: baseDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelOffset: 0,
    bevelSegments: isSoftwareGl ? 8 : 16,
    curveSegments: isSoftwareGl ? 32 : 56,
  });

  // Center along Z so front & back are symmetric
  geo.translate(0, 0, -baseDepth / 2);

  // Add smooth biconvex pharmaceutical pillow dome & clean non-inverted face UVs
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const fullRadius = radius + bevelSize;
  const maxHalfZ = baseDepth / 2 + bevelThickness;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const rNorm = Math.min(1, Math.hypot(x, y) / fullRadius);
    const zSign = z >= 0 ? 1 : -1;
    const zRatio = Math.min(1, Math.abs(z) / maxHalfZ);

    // Gentle biconvex dome across the face so studio softbox reflections curve organically
    const dome = (1 - rNorm * rNorm) * 0.11 * Math.pow(zRatio, 1.35);
    z += zSign * dome;
    pos.setZ(i, z);

    // Planar circular UVs on front face for crisp debossed brand stamp; neutral coat UV on back/side
    if (z > 0.05) {
      const u = x / (fullRadius * 2) + 0.5;
      const v = y / (fullRadius * 2) + 0.5;
      uv.setXY(i, u, v);
    } else {
      uv.setXY(i, 0.05, 0.05);
    }
  }

  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates procedural debossed pharmaceutical stamp textures (bump/normal height + subtle AO color
 * + micro roughness variation) for either:
 * - 'A' (crisp stamped Antidote "A" on the left rose half)
 * - 'plus' (clean stamped pharmaceutical "+" on the right ivory half)
 */
export function createTabletStampTextures(
  mark: 'A' | 'plus',
  baseHex: string,
  debossTintHex: string,
  maxAnisotropy: number
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;

  // 1. Height / Bump canvas (neutral surface = #c8c8c8, darker = pressed IN)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, size, size);

  // Ultra-subtle film-coat micro grain so glossy clearcoat feels tactile rather than CG sterile
  for (let i = 0; i < 2000; i++) {
    const gx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const gy = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(gx) * size;
    const py = Math.abs(gy) * size;
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.028)';
    bCtx.fillRect(px, py, 2, 2);
  }

  // Helper to stroke the stamped mark into any canvas context
  const drawMark = (
    ctx: CanvasRenderingContext2D,
    strokeStyle: string,
    lineWidth: number,
    blurPx = 0
  ) => {
    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.fillStyle = strokeStyle;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = lineWidth;
    if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;

    if (mark === 'A') {
      // Stamped geometric editorial "A" centered cleanly on the left semicircle
      const cx = size * 0.295;
      const cy = size * 0.50;
      const h = size * 0.22;
      const halfW = size * 0.092;

      ctx.beginPath();
      ctx.moveTo(cx - halfW, cy + h * 0.52);
      ctx.lineTo(cx, cy - h * 0.52);
      ctx.lineTo(cx + halfW, cy + h * 0.52);
      ctx.stroke();

      // Clean architectural crossbar
      ctx.beginPath();
      ctx.moveTo(cx - halfW * 0.58, cy + h * 0.16);
      ctx.lineTo(cx + halfW * 0.58, cy + h * 0.16);
      ctx.stroke();
    } else {
      // Subtle stamped pharmaceutical "+" centered cleanly on the right semicircle
      const cx = size * 0.705;
      const cy = size * 0.50;
      const arm = size * 0.074;

      ctx.beginPath();
      ctx.moveTo(cx, cy - arm);
      ctx.lineTo(cx, cy + arm);
      ctx.moveTo(cx - arm, cy);
      ctx.lineTo(cx + arm, cy);
      ctx.stroke();
    }

    ctx.restore();
  };

  // Subtle beveled shoulder lip around pressed indentation
  drawMark(bCtx, '#d6d6d6', 20, 3.5);
  // Smooth inner bevel wall
  drawMark(bCtx, '#6c6c6c', 14.5, 2.0);
  // Crisp deep debossed stamp trough
  drawMark(bCtx, '#1c1c1c', 9.5, 0.8);

  // 2. Albedo + Subtle Ambient Occlusion in the debossed trough
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);

  // Inner bevel shadow so the stamped "A" reads cleanly at every angle
  drawMark(cCtx, debossTintHex, 14, 2.5);
  drawMark(cCtx, debossTintHex, 9.5, 0.6);

  // 3. Roughness map (glossy outer film coat, slightly more matte pressed stamp floor)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#262626';
  rCtx.fillRect(0, 0, size, size);
  drawMark(rCtx, '#8c8c8c', 13, 1.8);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Builds a high-contrast studio product-photography softbox environment scene
 * (bright overhead & side softbox panels contrasted against dark negative-fill flags)
 * for PMREMGenerator so clearcoat tablets show crisp, curved liquid-glass reflections.
 */
export function buildSoftboxStudioEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x281f23);

  const geo = new THREE.PlaneGeometry(1, 1);

  const addPanel = (
    color: number,
    intensity: number,
    pos: [number, number, number],
    scale: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Signature wide overhead studio softbox (creates the sweeping liquid-glass highlight across the dome)
  addPanel(0xfffef9, 4.6, [0, 6.8, 2.8], [11.0, 3.8, 1]);
  // Crisp upper-left key strip softbox (warm studio white)
  addPanel(0xfff5ec, 3.8, [-6.8, 3.2, 4.8], [3.4, 8.2, 1]);
  // Cool-white right rim strip softbox (carves the ivory bevel)
  addPanel(0xf0f7ff, 3.4, [7.2, 2.2, 4.0], [3.0, 7.8, 1]);
  // Soft warm golden back kicker for edge luster
  addPanel(0xffd79a, 2.4, [1.8, -3.5, -6.2], [7.5, 3.2, 1]);
  // Soft porcelain bounce floor beneath the tablet
  addPanel(0xebe4d8, 1.25, [0, -6.4, 1.2], [16, 12, 1]);
  // Dark negative-fill studio flags flanking the softboxes for unmistakable glossy clearcoat contrast
  addPanel(0x110c0f, 1.0, [-3.4, 1.4, 6.0], [2.4, 7.2, 1]);
  addPanel(0x110c0f, 1.0, [4.0, -0.4, 5.8], [2.2, 6.8, 1]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();
  const rt = pmrem.fromScene(envScene, 0.022);

  geo.dispose();
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material) {
      obj.material.dispose();
    }
  });
  pmrem.dispose();

  return rt.texture;
}

/**
 * Generates a velvety radial warm-amber spill texture for the glowing core inside the seam.
 */
export function createWarmGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0.0, 'rgba(255, 238, 176, 0.90)');
  grad.addColorStop(0.26, 'rgba(255, 178, 72, 0.62)');
  grad.addColorStop(0.56, 'rgba(242, 106, 44, 0.25)');
  grad.addColorStop(0.82, 'rgba(228, 61, 18, 0.07)');
  grad.addColorStop(1.0, 'rgba(228, 61, 18, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft studio-lit elliptical contact shadow texture placed directly beneath the tablet.
 */
export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.04,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0.0, 'rgba(42, 24, 22, 0.42)');
  grad.addColorStop(0.42, 'rgba(54, 30, 26, 0.22)');
  grad.addColorStop(0.76, 'rgba(54, 30, 26, 0.06)');
  grad.addColorStop(1.0, 'rgba(54, 30, 26, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
