import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import type { OrganId } from '../../clinical/types';
import {
  createMedicalPBRMaterial,
  createContactShadowTexture,
  type AtlasMaterialCategory,
} from './medicalMaterials';

export interface OrganAtlasRig {
  id: OrganId;
  group: THREE.Group;
  meshes: THREE.Mesh[];
  materials: THREE.MeshPhysicalMaterial[];
  baseOpacities: number[];
  /** Secondary interior meshes (e.g., branching bronchi inside lungs) kept opaque when outer lobes soften on zoom. */
  interiorMaterials: THREE.MeshPhysicalMaterial[];
  focusTarget: THREE.Vector3;
  focusCameraPos: THREE.Vector3;
  pivotOrigin: THREE.Vector3;
}

export interface LoadedMedicalAtlas {
  root: THREE.Group;
  skinGroup: THREE.Group;
  skeletonGroup: THREE.Group;
  vesselsGroup: THREE.Group;
  skullMaterials: THREE.MeshPhysicalMaterial[];
  skeletonMaterials: THREE.MeshPhysicalMaterial[];
  organs: Record<OrganId, OrganAtlasRig>;
  pickables: THREE.Object3D[];
  collisionArcsGroup: THREE.Group;
  bounds: THREE.Box3;
  fullBodyTarget: THREE.Vector3;
  fullBodyCam: THREE.Vector3;
  dispose: () => void;
}

export interface AtlasLoadProgress {
  loadedFiles: number;
  totalFiles: number;
  percent: number;
  currentLabel: string;
}

const ATLAS_FILES = [
  { key: 'skin', url: '/models/anatomy/body_surface.glb', label: 'Human body surface' },
  { key: 'skeletal', url: '/models/anatomy/skeletal.glb', label: 'Adult human skeleton & skull' },
  { key: 'visceral', url: '/models/anatomy/visceral.glb', label: 'Lungs, liver, stomach, kidneys & GI tract' },
  { key: 'spleen', url: '/models/anatomy/spleen.glb', label: 'Spleen' },
  { key: 'cardiovascular', url: '/models/anatomy/cardiovascular.glb', label: 'Heart, arteries & veins' },
  { key: 'brain', url: '/models/anatomy/brain.glb', label: 'Human brain & brainstem' },
] as const;

let atlasPrefetchStarted = false;

/**
 * Quietly warms the browser HTTP cache for the 6 Draco GLB anatomy layers + Draco WASM decoder
 * once per session so navigating to the 3D Body Atlas opens near-instantly.
 */
export function prefetchAnatomyAtlas(): void {
  if (atlasPrefetchStarted || typeof window === 'undefined') return;
  atlasPrefetchStarted = true;
  const urls = [
    ...ATLAS_FILES.map((f) => f.url),
    '/draco/draco_wasm_wrapper.js',
    '/draco/draco_decoder.wasm',
  ];
  for (const url of urls) {
    fetch(url, { priority: 'low' } as RequestInit).catch(() => {
      // Best-effort cache warm-up; ignore offline or cancellation errors
    });
  }
}

// Meshes in Z-Anatomy that represent enveloping sacs, air-cavity casts, duplicate liver segments,
// or non-atlas oral/reproductive clutter that would visually occlude the core organs.
const HIDDEN_STRUCTURE_REGEX =
  /^(Pleura|Greater omentum|Lesser omentum|Mesocolon|Meso-appendix|Free taenia|Mesocolic taenia|Omental taenia|Falx cerebri|Spinal dura|Gingiva|Soft palate|Uvula of palate|Tongue|Mucosa of nasal cavity|Prostate|Glans penis|Corpus cavernosum|Corpus spongiosum|Testis|Epididymis|Ductus deferens|Seminal gland|Ejaculatory duct|Adenohypophysis|Neurohypophysis|Pineal gland|Parotid|Submandibular|Sublingual|Accessory parotid)|Tentorium cerebelli|segment of liver|Sinus of (frontal|sphenoid) bone/i;

const SKULL_BONE_REGEX =
  /Frontal bone|Parietal bone|Temporal bone|Occipital bone|Sphenoid bone|Ethmoid bone|Maxilla|Mandible|Zygomatic bone|Nasal bone|Lacrimal bone|Vomer|Palatine bone|concha|tooth|incisor|canine|premolar|molar/i;

function getZaName(obj: THREE.Object3D): string {
  const ownExtra = obj.userData?.za_name;
  if (typeof ownExtra === 'string' && ownExtra.trim().length > 0) return ownExtra.trim();
  // Three.js GLTFLoader wraps multi-primitive meshes (e.g. Liver, lung lobes, skull bones, brain gyri)
  // in a parent Group that holds extras.za_name while child primitive meshes are named "<name>_1", "<name>_2".
  const parentExtra = obj.parent?.userData?.za_name;
  if (typeof parentExtra === 'string' && parentExtra.trim().length > 0) return parentExtra.trim();
  return (obj.name || '')
    .replace(/_\d+$/, '')
    .replace(/_/g, ' ')
    .trim();
}

function classifySkeletalMesh(zaName: string): {
  category: AtlasMaterialCategory;
  isSkull: boolean;
  isTranslucentBone: boolean;
} {
  const isSkull = SKULL_BONE_REGEX.test(zaName);
  if (/tooth|incisor|canine|premolar|molar/i.test(zaName)) {
    return { category: 'teeth', isSkull: true, isTranslucentBone: true };
  }
  if (/costal cartilage/i.test(zaName)) {
    return { category: 'cartilage', isSkull: false, isTranslucentBone: true };
  }
  if (/sternum|manubrium|xiphoid/i.test(zaName)) {
    return { category: 'sternum', isSkull: false, isTranslucentBone: true };
  }
  if (/\brib\b/i.test(zaName)) {
    return { category: 'front_rib', isSkull: false, isTranslucentBone: true };
  }
  if (/cartilage|meniscus|disc/i.test(zaName)) {
    return { category: 'cartilage', isSkull, isTranslucentBone: isSkull };
  }
  return { category: 'bone', isSkull, isTranslucentBone: isSkull };
}

function classifyVisceralMesh(zaName: string): {
  category: AtlasMaterialCategory;
  organId: OrganId;
  isInterior?: boolean;
} {
  if (/lobe of (right|left) lung/i.test(zaName)) {
    return { category: 'lung', organId: 'lungs' };
  }
  if (/trachea|bronchus|epiglottis|laryngopharynx/i.test(zaName)) {
    return { category: 'bronchi', organId: 'lungs', isInterior: true };
  }
  if (/^Liver$/i.test(zaName) || /bile duct/i.test(zaName)) {
    return { category: 'liver', organId: 'liver' };
  }
  if (/gallbladder/i.test(zaName)) {
    return { category: 'gallbladder', organId: 'liver' };
  }
  if (/^Stomach$/i.test(zaName) || /^Oesophagus$/i.test(zaName)) {
    return { category: 'stomach', organId: 'stomach' };
  }
  if (/pancreas|pancreatic/i.test(zaName)) {
    return { category: 'pancreas', organId: 'stomach' };
  }
  if (/duodenum|jejunum|ileum/i.test(zaName)) {
    return { category: 'intestine_small', organId: 'stomach' };
  }
  if (/colon|appendix/i.test(zaName)) {
    return { category: 'intestine_large', organId: 'stomach' };
  }
  if (/kidney|renal pelvis|ureter|suprarenal/i.test(zaName)) {
    return { category: 'kidney', organId: 'kidneys' };
  }
  if (/urinary bladder|urethra/i.test(zaName)) {
    return { category: 'bladder', organId: 'kidneys' };
  }
  return { category: 'viscera_other', organId: 'stomach' };
}

function classifyCardioMesh(zaName: string): {
  category: AtlasMaterialCategory;
  organId: OrganId;
  isVessel: boolean;
} {
  if (
    /ventricle|atrium|auricle|valve|leaflet|papillary|septum|coronary|cardiac vein/i.test(zaName) &&
    !/pulmonary (artery|vein|trunk)/i.test(zaName)
  ) {
    if (/coronary artery|interventricular artery|circumflex artery/i.test(zaName)) {
      return { category: 'artery', organId: 'heart', isVessel: false };
    }
    if (/coronary sinus|cardiac vein|vein of left ventricle/i.test(zaName)) {
      return { category: 'vein', organId: 'heart', isVessel: false };
    }
    return { category: 'heart', organId: 'heart', isVessel: false };
  }

  if (/vein|vena cava|jugular|azygos|saphenous|cephalic|basilic|portal/i.test(zaName)) {
    return { category: 'vein', organId: 'blood', isVessel: true };
  }

  return { category: 'artery', organId: 'blood', isVessel: true };
}

/**
 * Re-parents a mesh into a target group while preserving its exact world transform
 * so all Z-Anatomy & BodyParts3D assets share one mathematically exact coordinate system.
 */
function attachPreservingWorldTransform(mesh: THREE.Mesh, targetGroup: THREE.Group): void {
  mesh.updateWorldMatrix(true, false);
  const worldMat = mesh.matrixWorld.clone();
  targetGroup.add(mesh);
  mesh.matrixAutoUpdate = true;
  worldMat.decompose(mesh.position, mesh.quaternion, mesh.scale);
  mesh.updateMatrix();
}

/**
 * Centers an organ group around its true anatomical bounding-box pivot so physiological
 * animations (systolic heartbeat, respiratory expansion) scale cleanly from the organ's center.
 */
function recenterOrganGroupPivot(rig: OrganAtlasRig): void {
  if (rig.meshes.length === 0) return;
  rig.group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();
  const meshCenter = new THREE.Vector3();

  for (const m of rig.meshes) {
    meshBox.setFromObject(m);
    if (meshBox.isEmpty()) continue;
    // For Brain close-up, frame the cranial brain (cerebrum, cerebellum, brainstem inside skull, Y > 1.48m)
    // rather than letting thoracic/lumbar spinal cord tracts drag the focus box down into the chest.
    if (rig.id === 'brain') {
      meshBox.getCenter(meshCenter);
      if (meshCenter.y < 1.48) continue;
    }
    box.union(meshBox);
  }
  if (box.isEmpty()) {
    for (const m of rig.meshes) {
      box.expandByObject(m);
    }
  }
  if (box.isEmpty()) return;

  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());

  // Shift group position to center, offset child meshes by -center so world coords stay identical
  rig.group.position.copy(center);
  for (const child of rig.group.children) {
    child.position.sub(center);
  }
  rig.group.updateMatrixWorld(true);
  rig.pivotOrigin.copy(center);
  rig.focusTarget.copy(center);

  // Compute ideal medical-atlas macro close-up camera distance from bounding size
  const radius = Math.max(size.length() * 0.5, 0.08);
  const dist =
    rig.id === 'blood'
      ? 1.55
      : rig.id === 'brain'
      ? Math.max(0.46, radius * 2.55)
      : rig.id === 'heart'
      ? Math.max(0.42, radius * 3.1)
      : rig.id === 'lungs'
      ? Math.max(0.68, radius * 2.45)
      : rig.id === 'liver'
      ? Math.max(0.56, radius * 2.55)
      : rig.id === 'kidneys'
      ? Math.max(0.58, radius * 2.65)
      : Math.max(0.66, radius * 2.35);

  const azimuthOffsetX =
    rig.id === 'liver'
      ? -0.18
      : rig.id === 'heart'
      ? 0.14
      : rig.id === 'brain'
      ? 0.16
      : rig.id === 'kidneys'
      ? -0.18
      : 0.12;
  const elevationOffsetY = rig.id === 'brain' ? 0.06 : 0.04;

  // Kidneys sit retroperitoneally (posterior): angle slightly oblique-anterior-right so they read clearly
  rig.focusCameraPos.set(
    center.x + azimuthOffsetX * dist * 1.1,
    center.y + elevationOffsetY,
    center.z + dist
  );
}

export async function loadRealMedicalAtlas(
  isSoftwareGl: boolean,
  onProgress?: (progress: AtlasLoadProgress) => void
): Promise<LoadedMedicalAtlas> {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/draco/');

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  root.name = 'MedicalAtlasRoot';

  const skinGroup = new THREE.Group();
  skinGroup.name = 'AdultHumanBodySurface';
  const skeletonGroup = new THREE.Group();
  skeletonGroup.name = 'AdultHumanSkeleton';
  const vesselsGroup = new THREE.Group();
  vesselsGroup.name = 'AnatomicalVessels';
  const collisionArcsGroup = new THREE.Group();
  collisionArcsGroup.name = 'PharmacologyCollisionArcs';

  const organIds: OrganId[] = ['brain', 'lungs', 'heart', 'liver', 'stomach', 'kidneys', 'blood'];
  const organs = {} as Record<OrganId, OrganAtlasRig>;
  for (const id of organIds) {
    const group = new THREE.Group();
    group.name = `Organ_${id}`;
    organs[id] = {
      id,
      group,
      meshes: [],
      materials: [],
      baseOpacities: [],
      interiorMaterials: [],
      focusTarget: new THREE.Vector3(0, 1.0, 0),
      focusCameraPos: new THREE.Vector3(0.25, 1.05, 1.0),
      pivotOrigin: new THREE.Vector3(0, 1.0, 0),
    };
    if (id === 'blood') {
      vesselsGroup.add(group);
    } else {
      root.add(group);
    }
  }

  root.add(skeletonGroup);
  root.add(vesselsGroup);
  root.add(collisionArcsGroup);
  // Render translucent outer skin last for clean alpha compositing
  skinGroup.renderOrder = 20;
  root.add(skinGroup);

  // Soft contact shadow disk grounded at soles of feet (Y = 0.002)
  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(0.92, 0.92);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shadowDisk = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisk.rotation.x = -Math.PI / 2;
  shadowDisk.position.set(0, 0.002, 0.01);
  shadowDisk.renderOrder = 1;
  root.add(shadowDisk);
  disposables.push(shadowTex, shadowGeo, shadowMat);

  // Material pool keyed by (organId or system + category) so every organ has independent pharmacology glow
  // while keeping total unique PBR materials small for silky mobile draw calls.
  const materialPool = new Map<string, THREE.MeshPhysicalMaterial>();
  const getPooledMaterial = (
    poolKey: string,
    category: AtlasMaterialCategory
  ): THREE.MeshPhysicalMaterial => {
    const existing = materialPool.get(poolKey);
    if (existing) return existing;
    const mat = createMedicalPBRMaterial(category, isSoftwareGl);
    materialPool.set(poolKey, mat);
    disposables.push(mat);
    return mat;
  };

  const registerOrganMaterial = (
    organId: OrganId,
    mat: THREE.MeshPhysicalMaterial,
    isInterior = false
  ) => {
    const rig = organs[organId];
    if (isInterior) {
      if (!rig.interiorMaterials.includes(mat)) rig.interiorMaterials.push(mat);
      return;
    }
    if (!rig.materials.includes(mat)) {
      rig.materials.push(mat);
      rig.baseOpacities.push(mat.opacity);
    }
  };

  const skullMaterials: THREE.MeshPhysicalMaterial[] = [];
  const skeletonMaterials: THREE.MeshPhysicalMaterial[] = [];
  const pickables: THREE.Object3D[] = [];

  // Load all 6 real Draco GLB files in parallel with live progress
  let loadedCount = 0;
  const totalFiles = ATLAS_FILES.length;

  const loadOne = (item: (typeof ATLAS_FILES)[number]) =>
    new Promise<{ key: (typeof ATLAS_FILES)[number]['key']; scene: THREE.Group }>((resolve, reject) => {
      gltfLoader.load(
        item.url,
        (gltf) => {
          loadedCount++;
          onProgress?.({
            loadedFiles: loadedCount,
            totalFiles,
            percent: Math.round((loadedCount / totalFiles) * 100),
            currentLabel: item.label,
          });
          resolve({ key: item.key, scene: gltf.scene });
        },
        undefined,
        (err) => reject(new Error(`Failed to load ${item.url}: ${String(err)}`))
      );
    });

  const loadedBundles = await Promise.all(ATLAS_FILES.map(loadOne));
  dracoLoader.dispose();

  for (const bundle of loadedBundles) {
    bundle.scene.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    bundle.scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        // Dispose any embedded default glTF materials since we apply calibrated medical PBR
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else if (mesh.material) {
          mesh.material.dispose();
        }
        if (mesh.geometry) {
          if (!mesh.geometry.attributes.normal) {
            mesh.geometry.computeVertexNormals();
          }
          disposables.push(mesh.geometry);
        }
        meshes.push(mesh);
      }
    });

    for (const mesh of meshes) {
      const zaName = getZaName(mesh);

      // 1. Real Adult Body Surface (BodyParts3D FMA7163 / FJ2810)
      if (bundle.key === 'skin') {
        const skinMat = getPooledMaterial('system:skin', 'skin');
        mesh.material = skinMat;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.renderOrder = 25;
        mesh.userData.anatomicalName = 'Adult Human Body Surface';
        attachPreservingWorldTransform(mesh, skinGroup);
        continue;
      }

      // Skip enveloping sacs & clutter meshes that obscure internal organs
      if (HIDDEN_STRUCTURE_REGEX.test(zaName)) {
        mesh.visible = false;
        mesh.removeFromParent();
        continue;
      }

      // 2. Real Adult Human Skeleton & Skull (Z-Anatomy)
      if (bundle.key === 'skeletal') {
        const { category, isSkull, isTranslucentBone } = classifySkeletalMesh(zaName);
        const poolKey = `${isSkull ? 'skull' : 'skel'}:${category}`;
        const mat = getPooledMaterial(poolKey, category);
        if (isSkull) {
          mat.transparent = true;
          mat.opacity = 0.28;
          mat.depthWrite = false;
          if (!skullMaterials.includes(mat)) skullMaterials.push(mat);
        } else if (!skeletonMaterials.includes(mat)) {
          skeletonMaterials.push(mat);
        }
        mesh.material = mat;
        mesh.castShadow = !isSoftwareGl && !isTranslucentBone;
        mesh.receiveShadow = !isSoftwareGl && !isTranslucentBone;
        mesh.renderOrder = isTranslucentBone ? 14 : 5;
        mesh.userData.anatomicalName = zaName;
        attachPreservingWorldTransform(mesh, skeletonGroup);
        continue;
      }

      // 3. Real Human Brain & Brainstem inside the Cranium (Z-Anatomy)
      if (bundle.key === 'brain') {
        const mat = getPooledMaterial('organ:brain:brain', 'brain');
        registerOrganMaterial('brain', mat);
        mesh.material = mat;
        mesh.castShadow = !isSoftwareGl;
        mesh.receiveShadow = !isSoftwareGl;
        mesh.renderOrder = 5;
        mesh.userData.organId = 'brain' satisfies OrganId;
        mesh.userData.anatomicalName = zaName;
        attachPreservingWorldTransform(mesh, organs.brain.group);
        organs.brain.meshes.push(mesh);
        pickables.push(mesh);
        continue;
      }

      // 4. Real Spleen (Z-Anatomy)
      if (bundle.key === 'spleen') {
        const mat = getPooledMaterial('organ:stomach:spleen', 'spleen');
        registerOrganMaterial('stomach', mat);
        mesh.material = mat;
        mesh.castShadow = !isSoftwareGl;
        mesh.receiveShadow = !isSoftwareGl;
        mesh.renderOrder = 5;
        mesh.userData.organId = 'stomach' satisfies OrganId;
        mesh.userData.anatomicalName = 'Spleen';
        attachPreservingWorldTransform(mesh, organs.stomach.group);
        organs.stomach.meshes.push(mesh);
        pickables.push(mesh);
        continue;
      }

      // 5. Real Thoracic, Abdominal & Pelvic Viscera (Z-Anatomy)
      if (bundle.key === 'visceral') {
        const { category, organId, isInterior } = classifyVisceralMesh(zaName);
        const mat = getPooledMaterial(`organ:${organId}:${category}`, category);
        registerOrganMaterial(organId, mat, Boolean(isInterior));
        const isTranslucentOrgan =
          category === 'lung' || category === 'intestine_small' || category === 'intestine_large';
        mesh.material = mat;
        mesh.castShadow = !isSoftwareGl && !isTranslucentOrgan;
        mesh.receiveShadow = !isSoftwareGl && !isTranslucentOrgan;
        mesh.renderOrder =
          category === 'lung'
            ? 12
            : category === 'intestine_small' || category === 'intestine_large'
            ? 13
            : 5;
        mesh.userData.organId = organId;
        mesh.userData.anatomicalName = zaName;
        attachPreservingWorldTransform(mesh, organs[organId].group);
        organs[organId].meshes.push(mesh);
        pickables.push(mesh);
        continue;
      }

      // 6. Real Heart + Anatomically Placed Arteries (Red) & Veins (Blue) (Z-Anatomy)
      if (bundle.key === 'cardiovascular') {
        const { category, organId } = classifyCardioMesh(zaName);
        const mat = getPooledMaterial(`organ:${organId}:${category}`, category);
        registerOrganMaterial(organId, mat);
        mesh.material = mat;
        mesh.castShadow = !isSoftwareGl && organId === 'heart';
        mesh.receiveShadow = !isSoftwareGl;
        mesh.renderOrder = organId === 'heart' ? 6 : 5;
        mesh.userData.organId = organId;
        mesh.userData.anatomicalName = zaName;
        attachPreservingWorldTransform(mesh, organs[organId].group);
        organs[organId].meshes.push(mesh);
        pickables.push(mesh);
        continue;
      }
    }
  }

  // Re-center every organ group around its true world-space anatomical pivot & compute close-up camera frames
  for (const id of organIds) {
    recenterOrganGroupPivot(organs[id]);
  }

  // Compute full-body hero framing focused on the complete standing adult figure (feet Y=0 to crown Y=1.72m)
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(skeletonGroup);
  const bodyCenter = bounds.getCenter(new THREE.Vector3());
  // Frame torso, head, and organs generously and centered in the viewport
  const fullBodyTarget = new THREE.Vector3(bodyCenter.x, 1.0, bodyCenter.z);
  const fullBodyCam = new THREE.Vector3(bodyCenter.x + 0.06, 1.03, 2.24);

  const dispose = () => {
    for (const d of disposables) {
      try {
        d.dispose();
      } catch {
        // ignore double dispose
      }
    }
  };

  return {
    root,
    skinGroup,
    skeletonGroup,
    vesselsGroup,
    skullMaterials,
    skeletonMaterials,
    organs,
    pickables,
    collisionArcsGroup,
    bounds,
    fullBodyTarget,
    fullBodyCam,
    dispose,
  };
}
