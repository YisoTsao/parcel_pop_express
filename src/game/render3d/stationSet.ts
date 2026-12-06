/**
 * Sorting-station set dressing (ART_002 / docs/SCENE_LAYOUT.md §遊玩畫面): back plank wall
 * with timber posts, shelves, a garden window, pendant lamps, the shipping door on the right,
 * and the station master's work desk on the left. Static, shared Kit resources, no rules.
 *
 * Layout is in board world units (1 = one parcel). The tray is centred at the origin; the
 * decorative belt loop ends at beltHalfExtent(). Landscape puts the desk left of the loop and
 * the truck (props.ts) right of it; portrait keeps only the wall + a few crates (the board
 * fills the phone, characters move next to the truck — see StationCast).
 */
import * as THREE from 'three';
import type { ChapterTheme } from '../../shared/theme';
import { beltHalfExtent } from './beltPath';
import { FLOOR_Y } from './scenery';
import { propsLayout } from './props';
import { Kit, PAL, bakeStatic, bannerTexture, flowerPot, gardenViewTexture, parcel, pendantLamp, plankWallTexture, wallShelf, windowFrame, workDesk } from './kitbash';

const WALL: Record<ChapterTheme, { plank: string; post: string; trim: string }> = {
  warehouse: { plank: '#D7B585', post: PAL.woodDk, trim: PAL.forest },
  dock: { plank: '#B8C2C0', post: '#6F6A66', trim: PAL.blue },
  freezer: { plank: '#D6E3E8', post: '#8FA6B0', trim: PAL.blue },
};

/** Character heights per layout (landscape reads as a room with big chibi staff, ART_002). */
export const CAST_SCALE = { landscape: 1.45, portrait: 1 };

export interface StationAnchors {
  /** Where the station master stands (behind the desk), facing +z; null in portrait. */
  girl: { x: number; z: number; facing: number; lookAt: number } | null;
  /** Where the courier cat stands. */
  cat: { x: number; z: number; facing: number; lookAt: number };
}

export function stationAnchors(W: number, H: number, aspect: number): StationAnchors {
  const portrait = aspect < 1.05;
  const hx = beltHalfExtent(W);
  const { truck } = propsLayout(W, H, aspect);
  if (portrait) return { girl: null, cat: { x: truck.x - 2.35, z: truck.z + 0.35, facing: 0.5, lookAt: 1.2 } };
  return {
    girl: { x: -(hx + 2.65), z: 0.05, facing: 0.38, lookAt: 1.1 },
    cat: { x: truck.x - 1.35, z: truck.z + 1.95, facing: -0.45, lookAt: -1.3 },
  };
}

export class StationSet {
  readonly root: THREE.Group;
  private readonly kit = new Kit();
  private readonly draft = new THREE.Group();

  constructor(theme: ChapterTheme, W: number, H: number, aspect: number, shadows: boolean) {
    this.draft.name = 'StationSet';
    this.kit.castShadow = shadows;
    const k = this.kit;
    const portrait = aspect < 1.05;
    const hx = beltHalfExtent(W);
    const hz = beltHalfExtent(H);
    const pal = WALL[theme];
    const floor = FLOOR_Y;
    const wallZ = -(hz + (portrait ? 1.4 : 1.25));
    const span = 48;

    // back wall: plank texture, skirting, timber posts and a top beam
    const tex = plankWallTexture(pal.plank, theme.length * 7);
    tex.repeat.set(span / 3.2, 2);
    const wallGeo = new THREE.PlaneGeometry(span, 8);
    const wallMat = k.own(new THREE.MeshStandardMaterial({ map: k.own(tex), roughness: 0.86 }));
    k.own(wallGeo);
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(0, floor + 4, wallZ);
    wall.receiveShadow = true;
    this.draft.add(wall);
    this.place(k.box(span, 0.34, 0.16, pal.trim, 'paint', 0.03), 0, floor + 0.17, wallZ + 0.08);
    this.place(k.box(span, 0.3, 0.34, pal.post, 'wood', 0.04), 0, floor + 4.3, wallZ + 0.17);
    for (let x = -20; x <= 20; x += 5) this.place(k.box(0.34, 8, 0.3, pal.post, 'wood', 0.04), x, floor + 4, wallZ + 0.15);
    // diagonal brace beams above the posts near the tray
    for (const s of [-1, 1]) {
      const brace = k.box(0.24, 2.6, 0.2, pal.post, 'wood', 0.03);
      brace.rotation.z = s * 0.75;
      this.place(brace, s * 4.1, floor + 3.6, wallZ + 0.2);
    }

    // window (left) and the shipping door (right)
    const view = gardenViewTexture(theme === 'freezer' ? 9 : 5);
    this.place(windowFrame(k, 2.2, 1.5, view), -(hx + 3.4), floor + 1.95, wallZ + 0.05);
    this.place(windowFrame(k, 1.5, 1.2, gardenViewTexture(13)), hx + 3.9, floor + 2.0, wallZ + 0.05);

    // shelves with parcels and ivy
    this.place(wallShelf(k, 2.4, 3), -(hx + 0.9), floor + 2.45, wallZ + 0.24);
    this.place(wallShelf(k, 2.2, 8), hx + 1.2, floor + 2.3, wallZ + 0.24);
    this.place(wallShelf(k, 2.0, 12), 0, floor + 3.1, wallZ + 0.24);
    // hanging red banner on the left post
    const banner = k.decal(0.9, 1.15, bannerTexture());
    this.place(banner, -(hx - 0.9), floor + 1.25, wallZ + 0.33);

    // pendant lamps over the work areas
    for (const x of [-(hx + 2.6), hx + 2.6]) this.place(pendantLamp(k, 0.9), x, floor + 4.6, wallZ + 1.1);

    // floor clutter along the wall: pallets with parcels, potted plant
    const pallet = (x: number, z: number, n: number) => {
      const g = new THREE.Group();
      const deck = k.box(1.3, 0.16, 1.1, PAL.woodLt, 'wood', 0.02);
      deck.position.y = 0.08;
      g.add(deck);
      const spots: [number, number, number][] = [[-0.3, 0.16, -0.2], [0.32, 0.16, -0.18], [0, 0.16, 0.26], [0.02, 0.62, -0.1]];
      spots.slice(0, n).forEach(([px, py, pz], i) => {
        const p = parcel(k, i === 3 ? 0.46 : 0.56, i % 2 ? PAL.kraftDk : PAL.kraft);
        p.position.set(px, py, pz);
        p.rotation.y = (i - 1.5) * 0.15;
        g.add(p);
      });
      this.place(g, x, floor, z);
    };
    pallet(hx + 2.0, wallZ + 0.9, 4);
    pallet(-(hx + 1.6), wallZ + 0.9, 2);
    this.place(flowerPot(k, 41, '#7DA466'), -(hx + 4.4), floor, wallZ + 0.7);
    this.place(flowerPot(k, 43, PAL.white), hx + 5.4, floor, wallZ + 0.7);

    if (!portrait) {
      // station master's desk (girl stands behind it; see stationAnchors)
      const desk = workDesk(k, bannerTexture());
      this.place(desk, -(hx + 2.7), floor, 1.15, 0.2);
      // parcel stack at the front-right corner, next to the truck ramp
      const { truck } = propsLayout(W, H, aspect);
      pallet(truck.x + 1.2, truck.z + 2.4, 4);
    }
    // everything here is static: one draw call per material
    this.root = bakeStatic(this.draft, k);
  }

  private place(o: THREE.Object3D, x: number, y: number, z: number, ry = 0): void {
    o.position.set(x, y, z);
    if (ry) o.rotation.y = ry;
    this.draft.add(o);
  }

  dispose(): void {
    this.kit.dispose();
  }
}
