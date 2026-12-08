import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { recolorUniform } from './equipmentColor';
import { CatAnimation, type CatActivity } from './catAnimation';
import { CHARACTER, ITEMS_BY_ID, SOCKETS, type Item, type Loadout, type Slot } from './catalog';

const gltfLoader = new GLTFLoader();
const textureLoader = new THREE.TextureLoader();
const equipment = new Map<string, Promise<GLTF | THREE.Texture>>();

function loadAsset(item: Item) {
  const url = item.mode === 'material' ? item.map : item.model;
  if (!url) return Promise.resolve(undefined);
  const cached = equipment.get(url);
  if (cached) return cached;
  const pending = item.mode === 'material' ? textureLoader.loadAsync(url).then(map => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false;
    map.anisotropy = 2;
    return map;
  }) : gltfLoader.loadAsync(url);
  equipment.set(url, pending);
  void pending.catch(() => equipment.delete(url));
  return pending;
}

type SlotAsset = { item: Item; node?: THREE.Object3D; geometries?: THREE.BufferGeometry[]; materials?: THREE.Material[] };

const nearlyEqual = (a: THREE.Matrix4, b: THREE.Matrix4) =>
  a.elements.every((n, i) => Math.abs(n - b.elements[i]!) < .0001);

/** One actor instance owns one cloned master skeleton and one mixer. */
export class CatCharacter {
  readonly root = new THREE.Group();
  readonly animation: CatAnimation;
  private readonly model: THREE.Object3D;
  private readonly body: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly originalMap: THREE.Texture | null;
  private readonly originalColor: THREE.Color;
  private readonly unmaskedBody: THREE.BufferGeometry;
  private readonly maskIndices: THREE.BufferAttribute;
  private readonly sockets = new Map<string, THREE.Object3D>();
  private readonly installed = new Map<Slot, SlotAsset>();
  private requested: Loadout = {};
  private alive = true;
  private carrying?: THREE.Object3D;
  private reduced = false;
  private base: CatActivity = 'idle';
  private carryTimer = 0;
  facing = 0;
  lookAt = 0;

  constructor(source: Pick<GLTF, 'scene' | 'animations'>, height = 1) {
    this.model = clone(source.scene);
    const body = this.model.getObjectByName(CHARACTER.body);
    if (!(body instanceof THREE.SkinnedMesh) || !(body.material instanceof THREE.MeshStandardMaterial) || !body.geometry.index || !this.model.getObjectByName(CHARACTER.rig)) {
      throw new Error('Invalid CAT_MASTER_RIG export');
    }
    this.body = body;
    this.maskIndices = body.geometry.index;
    this.unmaskedBody = body.geometry;
    this.material = body.material.clone();
    this.originalMap = this.material.map;
    this.originalColor = this.material.color.clone();
    body.material = this.material;
    body.castShadow = true;
    body.receiveShadow = true;
    // Rest pose bounds don't enclose walking or sleeping poses.
    body.frustumCulled = false;
    for (const name of Object.values(SOCKETS)) {
      const node = this.model.getObjectByName(name);
      if (!node) throw new Error(`CAT_MASTER_RIG is missing ${name}`);
      this.sockets.set(name, node);
    }
    this.root.name = 'CourierCat';
    this.root.scale.setScalar(height);
    this.root.add(this.model);
    this.animation = new CatAnimation(this.model, source.animations);
  }

  private rebindGarment(source: GLTF, tint?: string) {
    const node = new THREE.Group();
    const geometries: THREE.BufferGeometry[] = [];
    const master = this.body.skeleton;
    const meshes: THREE.SkinnedMesh[] = [];
    source.scene.updateMatrixWorld(true);
    source.scene.traverse(obj => { if (obj instanceof THREE.SkinnedMesh) meshes.push(obj); });
    if (!meshes.length) throw new Error('Garment has no skin');
    // Validate every palette before allocating or attaching anything.
    const palettes = meshes.map(mesh => {
      if (!nearlyEqual(mesh.matrixWorld, new THREE.Matrix4())) throw new Error('Garment must use master model space');
      return mesh.skeleton.bones.map((bone, i) => {
        const index = master.bones.findIndex(candidate => candidate.name === bone.name);
        if (index < 0 || !nearlyEqual(mesh.skeleton.boneInverses[i]!, master.boneInverses[index]!)) {
          throw new Error(`Garment bind pose differs at ${bone.name}`);
        }
        return index;
      });
    });
    meshes.forEach((mesh, i) => {
      const palette = palettes[i]!;
      let geometry = mesh.geometry;
      if (palette.some((boneIndex, j) => boneIndex !== j)) {
        geometry = geometry.clone();
        const sourceIndex = mesh.geometry.getAttribute('skinIndex');
        const remapped = new Uint16Array(sourceIndex.count * 4);
        for (let j = 0; j < sourceIndex.count; j++) {
          remapped[j * 4] = palette[sourceIndex.getX(j)]!;
          remapped[j * 4 + 1] = palette[sourceIndex.getY(j)]!;
          remapped[j * 4 + 2] = palette[sourceIndex.getZ(j)]!;
          remapped[j * 4 + 3] = palette[sourceIndex.getW(j)]!;
        }
        geometry.setAttribute('skinIndex', new THREE.BufferAttribute(remapped, 4));
      }
      if (tint) {
        const tinted = recolorUniform(geometry, tint);
        if (tinted !== geometry && geometry !== mesh.geometry) geometry.dispose();
        geometry = tinted;
      }
      if (geometry !== mesh.geometry) geometries.push(geometry);
      const rebound = new THREE.SkinnedMesh(geometry, mesh.material);
      rebound.name = mesh.name;
      rebound.bind(master, new THREE.Matrix4());
      rebound.castShadow = rebound.receiveShadow = true;
      rebound.frustumCulled = false;
      node.add(rebound);
    });
    return { node, geometries };
  }

  private applyMask(regions: number[], legHem?: number, winterHem?: number) {
    if (this.body.geometry.index !== this.maskIndices) {
      this.body.geometry.dispose();
      this.body.geometry = this.unmaskedBody;
    }
    if (!regions.length && legHem === undefined) return;
    const mask = this.body.geometry.getAttribute('_cat_mask');
    if (!mask) throw new Error('CatBody is missing visibility mask');
    const kept: number[] = [];
    const hidden = new Set(regions);
    const positions = this.unmaskedBody.getAttribute('position');
    // Test against rest coordinates, retaining the exposed cuffs, paws and tail.
    const covered = (index: number) => {
      if (hidden.has(mask.getX(index))) {
        if (winterHem === undefined) return true;
        const x = positions.getX(index);
        const depth = positions.getZ(index) - .073;
        const angle = Math.atan2(x, depth);
        const back = Math.max(0, -Math.cos(angle));
        const side = Math.abs(Math.sin(angle)) ** 2.4;
        const hem = winterHem + (winterHem === .234 ? .062 : .097) * back ** 6 + .136 * side;
        return positions.getY(index) > hem + .012;
      }
      if (legHem === undefined) return false;
      const height = positions.getY(index);
      return height >= legHem + .008 && height <= .223 &&
        Math.abs(positions.getX(index)) <= .235 && positions.getZ(index) >= -.087;
    };
    for (let i = 0; i < this.maskIndices.count; i += 3) {
      const a = this.maskIndices.getX(i);
      const b = this.maskIndices.getX(i + 1);
      const c = this.maskIndices.getX(i + 2);
      if (covered(a) && covered(b) && covered(c)) continue;
      kept.push(a, b, c);
    }
    const geometry = this.unmaskedBody.clone();
    geometry.setIndex(kept);
    this.body.geometry = geometry;
  }

  private remove(slot: Slot) {
    const old = this.installed.get(slot);
    old?.node?.removeFromParent();
    old?.geometries?.forEach(geometry => geometry.dispose());
    old?.materials?.forEach(material => material.dispose());
    this.installed.delete(slot);
    if (slot === 'fur') {
      this.material.map = this.originalMap;
      this.material.color.copy(this.originalColor);
      this.material.needsUpdate = true;
    }
    if (slot === 'outfit') {
      this.applyMask([]);
      this.sockets.get(SOCKETS.head)!.visible = true;
    }
  }

  async applyLook(look: Loadout, invalidate = () => {}) {
    // The object identity cancels older async previews. Clear removed slots immediately.
    this.requested = look;
    for (const slot of this.installed.keys()) {
      if (!look[slot]) this.remove(slot);
    }
    const jobs = Object.entries(look).map(async ([slot, id]) => {
      const item = ITEMS_BY_ID.get(id);
      if (!item || item.slot !== slot || this.installed.get(item.slot)?.item === item) return;
      try {
        const asset = await loadAsset(item);
        if (!this.alive || this.requested !== look) return;
        let node: THREE.Object3D | undefined;
        let geometries: THREE.BufferGeometry[] | undefined;
        let materials: THREE.Material[] | undefined;
        if (item.mode === 'rigid') {
          if (!asset || asset instanceof THREE.Texture) throw new Error('Missing rigid asset');
          const attachment = new THREE.Group();
          attachment.name = item.id;
          if (item.position) attachment.position.fromArray(item.position);
          if (item.rotation) attachment.rotation.set(item.rotation[0]!, item.rotation[1]!, item.rotation[2]!);
          attachment.scale.setScalar(item.scale ?? 1);
          attachment.add(asset.scene.clone(true));
          const tint = item.tint ? new THREE.Color(item.tint) : undefined;
          geometries = [];
          const localMaterials = new Map<THREE.Material, THREE.Material>();
          const tintMaterial = (source: THREE.Material) => {
            if (!tint || !(source instanceof THREE.MeshStandardMaterial)) return source;
            const cached = localMaterials.get(source);
            if (cached) return cached;
            const material = source.clone();
            material.color.multiply(tint);
            localMaterials.set(source, material);
            return material;
          };
          attachment.traverse(child => {
            if (!(child instanceof THREE.Mesh)) return;
            child.castShadow = true;
            if (tint && item.id === 'honey-cap') {
              const recolored = recolorUniform(child.geometry, item.tint!);
              if (recolored !== child.geometry) geometries!.push(recolored);
              child.geometry = recolored;
            } else if (tint) {
              child.material = Array.isArray(child.material) ? child.material.map(tintMaterial) : tintMaterial(child.material);
            }
          });
          materials = [...localMaterials.values()];
          node = attachment;
        } else if (item.mode === 'skinned') {
          if (!asset || asset instanceof THREE.Texture) throw new Error('Missing garment asset');
          const garment = this.rebindGarment(asset, item.tint);
          node = garment.node;
          node.name = item.id;
          geometries = garment.geometries;
        }
        this.remove(item.slot);
        if (item.mode === 'material') {
          this.material.map = asset instanceof THREE.Texture ? asset : this.originalMap;
          if (item.tint) this.material.color.set(item.tint);
          this.material.needsUpdate = true;
        } else if (item.mode === 'rigid' && node) {
          this.sockets.get(SOCKETS[item.slot])!.add(node);
        } else if (item.mode === 'skinned' && node) {
          this.model.add(node);
          if (item.slot === 'outfit') {
            const knit = item.id === 'reindeer-knit' || item.id === 'daisy-knit';
            const winter = knit || ['alpine-puffer', 'vanilla-sherpa', 'scarlet-duffle'].includes(item.id);
            this.applyMask(item.hideBody?.map(region => CHARACTER.bodyMasks[region]) ?? [], item.legHem,
              winter ? knit ? .234 : .205 : undefined);
            this.sockets.get(SOCKETS.head)!.visible = !item.coversHead;
          }
        }
        this.installed.set(item.slot, { item, node, geometries, materials });
        invalidate();
      } catch (error) {
        if (this.alive && this.requested === look) {
          this.remove(item.slot);
          invalidate();
          throw error;
        }
      }
    });
    invalidate();
    await Promise.all(jobs);
  }

  attachParcel(parcel: THREE.Object3D) {
    this.carrying = parcel;
    this.sockets.get('Socket_Chest')!.add(parcel);
  }

  setReducedMotion(reduced: boolean) {
    this.reduced = reduced;
    this.animation.setReducedMotion(reduced);
    if (reduced) this.root.rotation.y = this.lookAt;
  }

  setBase(state: 'idle' | 'walking' | 'sitting' | 'celebrate') {
    this.base = state === 'celebrate' ? 'idle' : state;
    this.animation.request(state === 'celebrate' ? 'happy' : state);
  }

  request(gesture: 'greeting' | 'happyJump' | 'pushParcel' | 'carryParcel') {
    if (gesture === 'pushParcel' || gesture === 'carryParcel') {
      this.carryTimer = .75;
      if (this.base !== 'walking' && this.base !== 'sitting') this.animation.request('happy');
    } else if (this.base === 'idle') {
      this.animation.request('happy');
    }
  }

  update(dt: number) {
    if (!this.reduced) {
      const angle = this.facing - this.root.rotation.y;
      this.root.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 8));
    }
    if (this.carrying) {
      this.carryTimer = Math.max(0, this.carryTimer - dt);
      this.carrying.position.z = this.reduced ? .1 : .1 + .035 * Math.sin(this.carryTimer / .75 * Math.PI);
    }
    this.animation.update(dt);
  }

  dispose() {
    this.alive = false;
    for (const slot of this.installed.keys()) this.remove(slot);
    this.body.skeleton.dispose();
    this.material.dispose();
    this.animation.dispose();
  }
}
