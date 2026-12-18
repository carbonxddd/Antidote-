import * as THREE from 'three';

export type AtlasMaterialCategory =
  | 'skin'
  | 'bone'
  | 'front_rib'
  | 'sternum'
  | 'cartilage'
  | 'teeth'
  | 'brain'
  | 'lung'
  | 'bronchi'
  | 'heart'
  | 'artery'
  | 'vein'
  | 'liver'
  | 'gallbladder'
  | 'stomach'
  | 'pancreas'
  | 'spleen'
  | 'kidney'
  | 'intestine_small'
  | 'intestine_large'
  | 'bladder'
  | 'viscera_other';

export interface MedicalMaterialSpec {
  color: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenColor?: number;
  sheenRoughness?: number;
  envMapIntensity: number;
  opacity?: number;
  transparent?: boolean;
  /** Subtle world-space organic micro-roughness/albedo variation (works cleanly without UVs). */
  organicMicroDetail?: boolean;
  /** Soft subsurface-like wrap warmth for living biological tissue. */
  warmWrapStrength?: number;
  /** Optional world-space Z translucency gradient (e.g. anterior ribs translucent, posterior ribs solid bone). */
  anteriorFade?: {
    zBack: number;
    zFront: number;
    alphaBack: number;
    alphaFront: number;
  };
}

const MATERIAL_SPECS: Record<AtlasMaterialCategory, MedicalMaterialSpec> = {
  // Translucent adult human body surface (handled specially by createTranslucentSkinMaterial)
  skin: {
    color: 0xdcc0ae,
    roughness: 0.52,
    metalness: 0.0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.65,
    sheen: 0.35,
    sheenColor: 0xf6dfd2,
    sheenRoughness: 0.7,
    envMapIntensity: 0.55,
    opacity: 0.14,
    transparent: true,
  },
  // Matte off-white human bone (rich warm ivory with zero chalky blowout)
  bone: {
    color: 0xd9ceba,
    roughness: 0.82,
    metalness: 0.0,
    clearcoat: 0.0,
    clearcoatRoughness: 1.0,
    sheen: 0.05,
    sheenColor: 0xefe7d6,
    sheenRoughness: 0.9,
    envMapIntensity: 0.32,
    organicMicroDetail: true,
    warmWrapStrength: 0.05,
  },
  // Ribcage: anterior ribs softly translucent so heart & lungs shine through, posterior arch solid ivory bone
  front_rib: {
    color: 0xd9ceba,
    roughness: 0.8,
    metalness: 0.0,
    clearcoat: 0.0,
    clearcoatRoughness: 1.0,
    sheen: 0.06,
    sheenColor: 0xefe7d6,
    sheenRoughness: 0.88,
    envMapIntensity: 0.32,
    opacity: 1.0,
    transparent: true,
    organicMicroDetail: true,
    warmWrapStrength: 0.05,
    anteriorFade: {
      zBack: -0.025,
      zFront: 0.04,
      alphaBack: 0.92,
      alphaFront: 0.22,
    },
  },
  // Anterior sternum (manubrium, body, xiphoid) translucent to open a clear window onto the heart
  sternum: {
    color: 0xd9ceba,
    roughness: 0.78,
    metalness: 0.0,
    clearcoat: 0.0,
    clearcoatRoughness: 1.0,
    sheen: 0.06,
    sheenColor: 0xefe7d6,
    sheenRoughness: 0.88,
    envMapIntensity: 0.34,
    opacity: 0.2,
    transparent: true,
    organicMicroDetail: true,
    warmWrapStrength: 0.05,
  },
  // Translucent anterior costal cartilage so heart & lungs read cleanly through the front ribcage
  cartilage: {
    color: 0xb6c6cc,
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.5,
    sheen: 0.14,
    sheenColor: 0xdce8ec,
    sheenRoughness: 0.7,
    envMapIntensity: 0.42,
    opacity: 0.22,
    transparent: true,
  },
  // Natural dental enamel
  teeth: {
    color: 0xebe4d4,
    roughness: 0.26,
    metalness: 0.0,
    clearcoat: 0.32,
    clearcoatRoughness: 0.28,
    sheen: 0.0,
    envMapIntensity: 0.62,
  },
  // Soft moist cerebral cortex & cerebellum
  brain: {
    color: 0xd29c8e,
    roughness: 0.46,
    metalness: 0.0,
    clearcoat: 0.2,
    clearcoatRoughness: 0.44,
    sheen: 0.26,
    sheenColor: 0xecc6ba,
    sheenRoughness: 0.68,
    envMapIntensity: 0.5,
    organicMicroDetail: true,
    warmWrapStrength: 0.18,
  },
  // Spongy rose-pink pulmonary lobes (softly translucent so cardiac notch & heart read prominently)
  lung: {
    color: 0xc2858c,
    roughness: 0.58,
    metalness: 0.0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.54,
    sheen: 0.3,
    sheenColor: 0xe2bec3,
    sheenRoughness: 0.74,
    envMapIntensity: 0.44,
    opacity: 0.66,
    transparent: true,
    organicMicroDetail: true,
    warmWrapStrength: 0.14,
  },
  // Cartilaginous trachea & branching bronchial tree
  bronchi: {
    color: 0xd4c0b4,
    roughness: 0.52,
    metalness: 0.0,
    clearcoat: 0.1,
    clearcoatRoughness: 0.52,
    sheen: 0.16,
    sheenColor: 0xeadcd2,
    sheenRoughness: 0.72,
    envMapIntensity: 0.42,
  },
  // Rich vibrant moist cardiac myocardium (clearly visible right behind the translucent front ribcage)
  heart: {
    color: 0xc22230,
    roughness: 0.34,
    metalness: 0.0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.34,
    sheen: 0.28,
    sheenColor: 0xf47a84,
    sheenRoughness: 0.6,
    envMapIntensity: 0.62,
    organicMicroDetail: true,
    warmWrapStrength: 0.24,
  },
  // Anatomically placed arteries (crimson red)
  artery: {
    color: 0xb61e24,
    roughness: 0.38,
    metalness: 0.0,
    clearcoat: 0.24,
    clearcoatRoughness: 0.42,
    sheen: 0.18,
    sheenColor: 0xe2686c,
    sheenRoughness: 0.64,
    envMapIntensity: 0.52,
    warmWrapStrength: 0.14,
  },
  // Anatomically placed veins (venous sapphire blue)
  vein: {
    color: 0x225190,
    roughness: 0.42,
    metalness: 0.0,
    clearcoat: 0.2,
    clearcoatRoughness: 0.44,
    sheen: 0.18,
    sheenColor: 0x6794cc,
    sheenRoughness: 0.66,
    envMapIntensity: 0.5,
    warmWrapStrength: 0.1,
  },
  // Smooth moist reddish-brown hepatic parenchyma
  liver: {
    color: 0x742a22,
    roughness: 0.34,
    metalness: 0.0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.36,
    sheen: 0.2,
    sheenColor: 0xa64e44,
    sheenRoughness: 0.62,
    envMapIntensity: 0.58,
    organicMicroDetail: true,
    warmWrapStrength: 0.16,
  },
  // Olive-emerald gallbladder
  gallbladder: {
    color: 0x4f703d,
    roughness: 0.38,
    metalness: 0.0,
    clearcoat: 0.26,
    clearcoatRoughness: 0.38,
    sheen: 0.18,
    sheenColor: 0x809c6c,
    sheenRoughness: 0.62,
    envMapIntensity: 0.54,
    warmWrapStrength: 0.12,
  },
  // Moist gastric serosa
  stomach: {
    color: 0xb96c61,
    roughness: 0.44,
    metalness: 0.0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.42,
    sheen: 0.24,
    sheenColor: 0xdca096,
    sheenRoughness: 0.68,
    envMapIntensity: 0.5,
    organicMicroDetail: true,
    warmWrapStrength: 0.16,
  },
  // Warm lobulated pancreas
  pancreas: {
    color: 0xc89e64,
    roughness: 0.58,
    metalness: 0.0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.52,
    sheen: 0.2,
    sheenColor: 0xe2c493,
    sheenRoughness: 0.74,
    envMapIntensity: 0.42,
    organicMicroDetail: true,
    warmWrapStrength: 0.14,
  },
  // Deep plum-mahogany spleen
  spleen: {
    color: 0x62243c,
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.28,
    clearcoatRoughness: 0.38,
    sheen: 0.22,
    sheenColor: 0x984c68,
    sheenRoughness: 0.64,
    envMapIntensity: 0.55,
    organicMicroDetail: true,
    warmWrapStrength: 0.16,
  },
  // Moist mahogany renal cortex (rich tone so both kidneys read distinctly behind gently translucent intestines)
  kidney: {
    color: 0xa6312d,
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.28,
    clearcoatRoughness: 0.38,
    sheen: 0.24,
    sheenColor: 0xdc6e68,
    sheenRoughness: 0.62,
    envMapIntensity: 0.58,
    organicMicroDetail: true,
    warmWrapStrength: 0.22,
  },
  // Warm pale rose small intestine (gently translucent so both retroperitoneal kidneys are visible behind)
  intestine_small: {
    color: 0xc28375,
    roughness: 0.46,
    metalness: 0.0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.46,
    sheen: 0.22,
    sheenColor: 0xe0b0a4,
    sheenRoughness: 0.7,
    envMapIntensity: 0.46,
    opacity: 0.42,
    transparent: true,
    organicMicroDetail: true,
    warmWrapStrength: 0.16,
  },
  // Dusky rose-terracotta large intestine / colon (gently translucent so kidneys shine through)
  intestine_large: {
    color: 0xa76960,
    roughness: 0.5,
    metalness: 0.0,
    clearcoat: 0.16,
    clearcoatRoughness: 0.46,
    sheen: 0.22,
    sheenColor: 0xcd948b,
    sheenRoughness: 0.72,
    envMapIntensity: 0.45,
    opacity: 0.44,
    transparent: true,
    organicMicroDetail: true,
    warmWrapStrength: 0.15,
  },
  // Soft warm detrusor urinary bladder
  bladder: {
    color: 0xb4746b,
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.46,
    sheen: 0.22,
    sheenColor: 0xd69f98,
    sheenRoughness: 0.7,
    envMapIntensity: 0.46,
    warmWrapStrength: 0.14,
  },
  // Thyroid, adrenal, oesophagus, ureters
  viscera_other: {
    color: 0xb47b6c,
    roughness: 0.5,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.48,
    sheen: 0.18,
    sheenColor: 0xd3a396,
    sheenRoughness: 0.72,
    envMapIntensity: 0.45,
    warmWrapStrength: 0.14,
  },
};

/**
 * Adds subtle UV-free 3D world-space micro-variation + soft subsurface wrap warmth to PBR tissue/bone
 * so real medical meshes (which often omit UVs) look like living moist tissue / matte bone rather than flat plastic.
 */
function attachOrganicTissueMicroShader(
  mat: THREE.MeshPhysicalMaterial,
  spec: MedicalMaterialSpec,
  keySuffix: string
): void {
  if (!spec.organicMicroDetail && !spec.warmWrapStrength && !spec.anteriorFade) return;
  const microAmp = spec.organicMicroDetail ? 0.055 : 0.0;
  const wrapAmp = spec.warmWrapStrength ?? 0.0;
  const fade = spec.anteriorFade;
  const fadeKey = fade ? `${fade.zBack}-${fade.zFront}-${fade.alphaBack}-${fade.alphaFront}` : 'none';

  mat.customProgramCacheKey = () => `antidote-tissue-${keySuffix}-${microAmp}-${wrapAmp}-${fadeKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAtlasWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vAtlasWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    const anteriorFadeChunk = fade
      ? `float antT = smoothstep(${fade.zBack.toFixed(4)}, ${fade.zFront.toFixed(4)}, vAtlasWorldPos.z);
        gl_FragColor.a *= mix(${fade.alphaBack.toFixed(4)}, ${fade.alphaFront.toFixed(4)}, antT);`
      : '';

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAtlasWorldPos;
        float atlasHash3(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float atlasNoise3(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(atlasHash3(i + vec3(0,0,0)), atlasHash3(i + vec3(1,0,0)), f.x),
                mix(atlasHash3(i + vec3(0,1,0)), atlasHash3(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(atlasHash3(i + vec3(0,0,1)), atlasHash3(i + vec3(1,0,1)), f.x),
                mix(atlasHash3(i + vec3(0,1,1)), atlasHash3(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float microN = atlasNoise3(vAtlasWorldPos * 62.0) * 0.65 + atlasNoise3(vAtlasWorldPos * 140.0) * 0.35;
        diffuseColor.rgb *= (1.0 + (microN - 0.5) * ${(microAmp * 2.0).toFixed(4)});`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (microN - 0.5) * ${(microAmp * 1.6).toFixed(4)}, 0.18, 0.92);`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDirW = normalize(vViewPosition);
        float rimTissue = pow(1.0 - clamp(abs(dot(normalize(normal), viewDirW)), 0.0, 1.0), 2.4);
        gl_FragColor.rgb += diffuseColor.rgb * vec3(1.12, 0.78, 0.72) * rimTissue * ${wrapAmp.toFixed(4)};
        ${anteriorFadeChunk}
        #include <dithering_fragment>`
      );
  };
}

/**
 * Creates a smooth, realistic translucent adult human body surface material with soft Fresnel rim lighting.
 * Center stays crystal-clear so skeleton and viscera read sharply; silhouette edges pick up soft warm rim light.
 */
export function createTranslucentSkinMaterial(isSoftwareGl: boolean): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xdcc2b2),
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: isSoftwareGl ? 0.0 : 0.12,
    clearcoatRoughness: 0.55,
    sheen: 0.42,
    sheenColor: new THREE.Color(0xf7e3d6),
    sheenRoughness: 0.68,
    envMapIntensity: 0.5,
    transparent: true,
    opacity: 1.0,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  mat.customProgramCacheKey = () => 'antidote-translucent-skin-fresnel-v1';
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `vec3 skinViewDir = normalize(vViewPosition);
      float ndotv = clamp(abs(dot(normalize(normal), skinViewDir)), 0.0, 1.0);
      float fresnel = pow(1.0 - ndotv, 2.35);
      float edgeGlow = pow(1.0 - ndotv, 4.0);
      vec3 rimTint = vec3(0.96, 0.87, 0.82);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, rimTint, fresnel * 0.58) + rimTint * edgeGlow * 0.24;
      float baseAlpha = mix(0.045, 0.42, fresnel);
      gl_FragColor.a = clamp(baseAlpha * opacity, 0.0, 0.62);
      #include <dithering_fragment>`
    );
  };

  return mat;
}

export function createMedicalPBRMaterial(
  category: AtlasMaterialCategory,
  isSoftwareGl: boolean
): THREE.MeshPhysicalMaterial {
  if (category === 'skin') {
    return createTranslucentSkinMaterial(isSoftwareGl);
  }

  const spec = MATERIAL_SPECS[category];
  const params: THREE.MeshPhysicalMaterialParameters = {
    color: new THREE.Color(spec.color),
    roughness: spec.roughness,
    metalness: spec.metalness,
    clearcoat: isSoftwareGl ? spec.clearcoat * 0.5 : spec.clearcoat,
    clearcoatRoughness: spec.clearcoatRoughness,
    sheen: isSoftwareGl ? 0 : spec.sheen,
    sheenRoughness: spec.sheenRoughness ?? 0.7,
    envMapIntensity: spec.envMapIntensity,
    transparent: Boolean(spec.transparent),
    opacity: spec.opacity ?? 1.0,
    depthWrite: !spec.transparent,
    side: THREE.FrontSide,
  };
  if (spec.sheenColor !== undefined) {
    params.sheenColor = new THREE.Color(spec.sheenColor);
  }
  const mat = new THREE.MeshPhysicalMaterial(params);

  attachOrganicTissueMicroShader(mat, spec, category);
  return mat;
}

/**
 * Generates a soft radial contact shadow plane for grounding the standing adult anatomy figure.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(8, 9, 13, 0.58)');
  grad.addColorStop(0.45, 'rgba(8, 9, 13, 0.28)');
  grad.addColorStop(0.8, 'rgba(8, 9, 13, 0.06)');
  grad.addColorStop(1, 'rgba(8, 9, 13, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
